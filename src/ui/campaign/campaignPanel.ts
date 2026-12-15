import { CHASSIS_CATALOG } from '../../core/battle/chassis.ts';
import {
  buildEncounterForAttack,
  canBuildAtNode,
  cancelProduction,
  endCampaignTurn,
  getOwnedCount,
  getPlayerTurnIncome,
  getSquadsAtNode,
  moveSquadFriendly,
  queueProduction,
  repairSquadInstant,
  resolveEncounterHeadless,
  type BattleEncounter,
  type CampaignState
} from '../../core/campaign/campaignEngine.ts';
import { JUPITER_NODES, JUPITER_NODE_MAP, type NodeKind } from '../../core/campaign/jupiterMap.ts';
import { soundSynth } from '../../render/soundSynth.ts';

export interface CampaignPanelCallbacks {
  getCampaign: () => CampaignState;
  onCampaignMutated: () => void;
  onResetCampaign: () => void;
  onLaunchLiveBattle: (title: string, subtitle: string, encounter: BattleEncounter) => void;
  onOpenGarage: () => void;
}

const KIND_ICON: Record<NodeKind, string> = {
  hq: '★',
  factory: '⚙',
  mine: '⛏',
  outpost: '⬡',
  fortress: '⬢'
};

const KIND_LABEL: Record<NodeKind, string> = {
  hq: '總部基地（可生產／免費維修）',
  factory: '兵工廠（可生產／免費維修）',
  mine: '高產出資源礦場',
  outpost: '戰術前哨站',
  fortress: '區域防禦要塞'
};

export class CampaignPanelController {
  private readonly root: HTMLElement;
  private readonly cb: CampaignPanelCallbacks;
  private selectedNodeId = 'europa_hq';
  private flashNotice = '';

  constructor(root: HTMLElement, cb: CampaignPanelCallbacks) {
    this.root = root;
    this.cb = cb;
    this.render();
  }

  public render(): void {
    const camp = this.cb.getCampaign();
    const selDef = JUPITER_NODE_MAP[this.selectedNodeId] || JUPITER_NODES[0];
    const selRt = camp.nodes[selDef.id];
    const income = getPlayerTurnIncome(camp);
    const owned = getOwnedCount(camp);

    this.root.innerHTML = `
      <div class="ch-stack">
        <!-- Campaign Top Bar -->
        <div class="ch-card ch-row-between">
          <div class="ch-row" style="gap: 10px;">
            <span class="ch-badge ch-mono"><strong>第 ${camp.turn} 回合</strong></span>
            <span class="ch-badge ch-mono">軍費：<strong style="color:var(--warning,#f59e0b);">${camp.credits.toLocaleString()} Cr</strong> (+${income}/回合)</span>
            <span class="ch-badge ch-mono">佔領據點：<strong>${owned} / ${JUPITER_NODES.length}</strong></span>
            <span class="ch-badge ch-mono">現役機體：<strong>${Object.keys(camp.units).length} 架</strong></span>
            <span class="ch-badge ch-mono">產線排程：<strong>${camp.productionQueue.length} 筆</strong></span>
          </div>
          <div class="ch-row" style="gap: 6px;">
            <button id="campGarageBtn" class="ch-btn">🔧 機體改裝廠</button>
            <button id="campEndTurn" class="ch-btn ch-btn-primary" ${camp.victory ? 'disabled' : ''}>⏭ 結束本回合（結算收入與量產）</button>
            <button id="campNewGame" class="ch-btn ch-btn-danger">🔄 重新開始戰役</button>
          </div>
        </div>

        ${
          camp.victory
            ? `<div class="ch-lint-bar is-ok" style="padding: 12px 14px; font-size: 14px;">
                <strong>🏆 木星衛星戰役全勝通關！</strong> 你在第 ${camp.turn} 回合以自製 OKE AI 軍團成功攻陷蓋尼米德企業總部核心！
               </div>`
            : ''
        }

        ${
          this.flashNotice
            ? `<div class="ch-lint-bar is-warn ch-xs">${this.flashNotice}</div>`
            : ''
        }

        <!-- Star Map + Node Command Panel -->
        <div class="ch-campaign-grid">
          <div class="ch-card ch-stack-sm">
            <div class="ch-row-between">
              <div>
                <h2 class="ch-h2">木星三大衛星戰略星圖（點擊任一據點下達調度、量產或進攻）</h2>
                <span class="ch-xs ch-muted">藍點＝我方據點 · 紅點＝敵方據點 · 虛線＝軌道連結航線 · ★總部 ⚙工廠 ⛏礦場 ⬢要塞</span>
              </div>
            </div>
            <div class="ch-map-wrap">
              ${this.renderStarMapSvg(camp)}
            </div>
          </div>

          <aside class="ch-card ch-stack-sm">
            ${this.renderNodePanelHtml(camp, selDef.id)}
          </aside>
        </div>

        <!-- Campaign Event Log -->
        <div class="ch-card ch-stack-sm">
          <strong class="ch-xs">戰役指揮部日誌</strong>
          <div class="ch-log-list ch-xs ch-mono">
            ${camp.logs.slice(0, 10).map((line) => `<div class="ch-log-line">${line}</div>`).join('')}
          </div>
        </div>
      </div>
    `;

    this.wireEvents(camp, selDef.id, selRt.owner);
  }

  private renderStarMapSvg(camp: CampaignState): string {
    // Draw unique undirected edges
    const drawn = new Set<string>();
    const edges: string[] = [];
    for (const n of JUPITER_NODES) {
      for (const nbId of n.neighbors) {
        const key = [n.id, nbId].sort().join('--');
        if (drawn.has(key)) continue;
        drawn.add(key);
        const nb = JUPITER_NODE_MAP[nbId];
        if (!nb) continue;
        const bothPlayer = camp.nodes[n.id].owner === 'player' && camp.nodes[nbId].owner === 'player';
        const isFrontline = camp.nodes[n.id].owner !== camp.nodes[nbId].owner;
        const stroke = bothPlayer
          ? 'var(--chart-1, #38bdf8)'
          : isFrontline
            ? 'var(--warning, #f59e0b)'
            : 'var(--border, #334155)';
        const dash = isFrontline ? 'stroke-dasharray="6 4"' : '';
        edges.push(
          `<line x1="${n.x}" y1="${n.y}" x2="${nb.x}" y2="${nb.y}" stroke="${stroke}" stroke-width="${bothPlayer ? 3 : 2}" ${dash} opacity="0.78" />`
        );
      }
    }

    const nodeEls = JUPITER_NODES.map((n) => {
      const rt = camp.nodes[n.id];
      const isPlayer = rt.owner === 'player';
      const isSel = n.id === this.selectedNodeId;
      const squads = getSquadsAtNode(camp, n.id);
      const unitCount = isPlayer
        ? squads.reduce((a, s) => a + s.unitIds.length, 0)
        : rt.enemyGarrison.length;
      const hasReadySquad = isPlayer && squads.some((s) => !s.movedThisTurn);
      const fill = isPlayer ? 'var(--chart-1, #38bdf8)' : 'var(--error, #ef4444)';
      const r = n.kind === 'fortress' || n.kind === 'hq' ? 22 : 18;

      return `
        <g class="ch-map-node" data-nid="${n.id}" style="cursor: pointer;">
          ${isSel ? `<circle cx="${n.x}" cy="${n.y}" r="${r + 7}" fill="none" stroke="var(--warning, #f59e0b)" stroke-width="2.5" stroke-dasharray="4 3" />` : ''}
          ${hasReadySquad ? `<circle cx="${n.x}" cy="${n.y}" r="${r + 3}" fill="none" stroke="var(--success, #22c55e)" stroke-width="1.8" opacity="0.8" />` : ''}
          <circle cx="${n.x}" cy="${n.y}" r="${r}" fill="${fill}" stroke="var(--foreground, #f1f5f9)" stroke-width="${isSel ? 2.5 : 1.5}" />
          <text x="${n.x}" y="${n.y + 5}" text-anchor="middle" font-size="15" font-weight="700" fill="#081018">${KIND_ICON[n.kind]}</text>
          <text x="${n.x}" y="${n.y + r + 15}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--foreground, #e6edf6)">${n.name.split('・').pop()}</text>
          ${
            unitCount > 0
              ? `<rect x="${n.x + r - 10}" y="${n.y - r - 8}" width="32" height="17" rx="8" fill="var(--card, #151c27)" stroke="${fill}" stroke-width="1.2" />
                 <text x="${n.x + r + 6}" y="${n.y - r + 4}" text-anchor="middle" font-size="12" font-weight="700" fill="var(--foreground, #e6edf6)">${unitCount}機</text>`
              : ''
          }
        </g>
      `;
    }).join('');

    return `
      <svg viewBox="0 0 1020 410" class="ch-star-svg" role="img" aria-label="木星衛星戰略星圖">
        <!-- Sector backdrop zones -->
        <rect x="12" y="12" width="410" height="386" rx="10" fill="var(--content, #0f1620)" stroke="var(--border, #293548)" opacity="0.65" />
        <rect x="434" y="12" width="356" height="386" rx="10" fill="var(--content, #0f1620)" stroke="var(--border, #293548)" opacity="0.65" />
        <rect x="802" y="12" width="206" height="386" rx="10" fill="var(--content, #0f1620)" stroke="var(--border, #293548)" opacity="0.65" />
        <text x="26" y="34" font-size="13" font-weight="700" fill="var(--muted-foreground, #93a4ba)">歐羅巴 · 冰原前線</text>
        <text x="448" y="34" font-size="13" font-weight="700" fill="var(--muted-foreground, #93a4ba)">艾歐 · 火山工業帶</text>
        <text x="816" y="34" font-size="13" font-weight="700" fill="var(--muted-foreground, #93a4ba)">蓋尼米德 · 總部</text>
        ${edges.join('')}
        ${nodeEls}
      </svg>
    `;
  }

  private renderNodePanelHtml(camp: CampaignState, nodeId: string): string {
    const def = JUPITER_NODE_MAP[nodeId];
    const rt = camp.nodes[nodeId];
    const isPlayer = rt.owner === 'player';

    const header = `
      <div class="ch-divider-bottom">
        <div class="ch-row-between">
          <strong style="font-size: 15px;">${KIND_ICON[def.kind]} ${def.name}</strong>
          <span class="ch-badge" style="color:${isPlayer ? 'var(--chart-1,#38bdf8)' : 'var(--error,#ef4444)'}; border-color:${isPlayer ? 'var(--chart-1,#38bdf8)' : 'var(--error,#ef4444)'};">
            ${isPlayer ? '我方控制' : '敵軍佔領'}
          </span>
        </div>
        <div class="ch-xs ch-muted" style="margin-top: 3px;">
          ${def.sectorLabel} · ${KIND_LABEL[def.kind]} · 每回合軍費 +${def.income} Cr${!isPlayer ? ` · 佔領獎金 +${def.bounty} Cr` : ''}
        </div>
        <div class="ch-tip-box ch-xs" style="margin-top: 6px;">${def.intel}</div>
      </div>
    `;

    if (isPlayer) {
      const squads = getSquadsAtNode(camp, nodeId);
      const canBuild = canBuildAtNode(camp, nodeId);
      const models = Object.values(camp.models);
      const queueHere = camp.productionQueue.filter((q) => q.targetNodeId === nodeId);

      const squadsHtml =
        squads.length === 0
          ? `<div class="ch-xs ch-muted">此據點目前沒有駐軍小隊。</div>`
          : squads
              .map((sq) => {
                const unitsHtml = sq.unitIds
                  .map((uid) => {
                    const u = camp.units[uid];
                    const m = u ? camp.models[u.modelId] : null;
                    if (!u || !m) return '';
                    const hpPct = Math.round(u.hpRatio * 100);
                    return `<div class="ch-row-between ch-xs ch-mono"><span>• ${m.name} (${CHASSIS_CATALOG[m.chassisId].shortName})</span><span>HP ${hpPct}%</span></div>`;
                  })
                  .join('');

                const needsRepair = sq.unitIds.some((uid) => (camp.units[uid]?.hpRatio ?? 1) < 0.999);
                const moveBtns = sq.movedThisTurn
                  ? `<span class="ch-xs ch-muted">本回合已行動，請按「結束回合」恢復行動力。</span>`
                  : def.neighbors
                      .map((nbId) => {
                        const nb = JUPITER_NODE_MAP[nbId];
                        const isEnemy = camp.nodes[nbId].owner === 'enemy';
                        return `<button class="ch-btn ch-btn-sm ${isEnemy ? 'ch-btn-danger' : ''} camp-move-btn" data-sq="${sq.id}" data-to="${nbId}">
                          ${isEnemy ? `⚔️ 進攻 ${nb.name.split('・').pop()}` : `➜ 移防 ${nb.name.split('・').pop()}`}
                        </button>`;
                      })
                      .join('');

                return `
                  <div class="ch-team-box ch-stack-sm">
                    <div class="ch-row-between">
                      <strong class="ch-xs">${sq.name} (${sq.unitIds.length}/3 機)</strong>
                      <div class="ch-row" style="gap: 4px;">
                        ${needsRepair ? `<button class="ch-btn ch-btn-sm camp-repair-btn" data-sq="${sq.id}">🔧 緊急維修</button>` : ''}
                        <span class="ch-badge ch-mono">${sq.movedThisTurn ? '已行動' : '可出擊'}</span>
                      </div>
                    </div>
                    ${unitsHtml}
                    <div class="ch-row" style="gap: 5px; padding-top: 4px;">${moveBtns}</div>
                  </div>
                `;
              })
              .join('');

      const factoryHtml = canBuild
        ? `
          <div class="ch-team-box ch-stack-sm">
            <strong class="ch-xs">⚙ OKE 兵工廠量產排程</strong>
            <div class="ch-row" style="gap: 6px;">
              <select id="campBuildModel" class="ch-select" style="flex: 1;">
                ${models
                  .map((m) => `<option value="${m.id}">${m.name} — ${m.buildCost} Cr (${m.buildTurns}回合)</option>`)
                  .join('')}
              </select>
              <button id="campQueueBuild" class="ch-btn ch-btn-primary ch-btn-sm">下單量產</button>
            </div>
            ${
              queueHere.length > 0
                ? `<div class="ch-stack-sm" style="gap: 4px;">
                    ${queueHere
                      .map((q) => {
                        const m = camp.models[q.modelId];
                        const refund = q.paidCost ?? m?.buildCost ?? 0;
                        return `
                          <div class="ch-row-between ch-toolbar-sub ch-xs ch-mono" style="padding: 4px 7px;">
                            <span>• ${m?.name || 'OKE'}（剩 ${q.turnsLeft} 回合）</span>
                            <button class="ch-btn ch-btn-sm ch-btn-danger camp-cancel-prod" data-oid="${q.id}" title="取消此筆量產並全額退還 ${refund} Cr">✕ 取消 (+${refund} Cr)</button>
                          </div>
                        `;
                      })
                      .join('')}
                  </div>`
                : `<div class="ch-xs ch-muted">完工的新機將自動編入本基地未滿 3 機的小隊，或成立新小隊。</div>`
            }
          </div>
        `
        : '';

      return `${header}<div class="ch-stack-sm">${squadsHtml}${factoryHtml}</div>`;
    }

    // Enemy-owned node panel: Intel + Ready adjacent player squads to attack / drill!
    const garrisonHtml =
      rt.enemyGarrison.length === 0
        ? `<div class="ch-xs ch-muted">駐軍已被清空，派兵即可佔領！</div>`
        : rt.enemyGarrison
            .map(
              (en) => `
                <div class="ch-row-between ch-xs ch-mono">
                  <span>• ${en.name}（${CHASSIS_CATALOG[en.chassisId].shortName}）</span>
                  <span>HP ${Math.round(en.hpRatio * 100)}%</span>
                </div>
              `
            )
            .join('');

    const adjacentReadySquads = def.neighbors.flatMap((nbId) =>
      camp.nodes[nbId]?.owner === 'player'
        ? getSquadsAtNode(camp, nbId).filter((s) => !s.movedThisTurn)
        : []
    );

    const attackHtml =
      adjacentReadySquads.length === 0
        ? `<div class="ch-lint-bar is-warn ch-xs">目前相鄰的我方據點沒有可行動的小隊。請先將小隊調度至相鄰據點，或結束回合恢復行動力。</div>`
        : `
          <div class="ch-team-box ch-stack-sm">
            <strong class="ch-xs">選擇發起進攻的我方小隊</strong>
            <select id="campAttackSquad" class="ch-select" style="max-width: 100%;">
              ${adjacentReadySquads
                .map(
                  (s) =>
                    `<option value="${s.id}">${s.name}（${s.unitIds.length}機 · 來自 ${JUPITER_NODE_MAP[s.nodeId].name.split('・').pop()}）</option>`
                )
                .join('')}
            </select>
            <div class="ch-row" style="gap: 6px;">
              <button id="campBtnDrill" class="ch-btn ch-btn-sm" title="免費模擬測試我方 AI 能否打贏，不造成戰損">🎯 免費戰術演習</button>
              <button id="campBtnLive" class="ch-btn ch-btn-primary ch-btn-sm">⚔️ 親自觀戰決戰</button>
              <button id="campBtnAuto" class="ch-btn ch-btn-sm" title="背景執行完整 3v3 確定性物理演算並即時結算">⚡ 極速真實演算</button>
            </div>
          </div>
        `;

    return `
      ${header}
      <div class="ch-team-box ch-stack-sm">
        <strong class="ch-xs">敵方駐軍情報 (${rt.enemyGarrison.length} 機)</strong>
        ${garrisonHtml}
      </div>
      ${attackHtml}
    `;
  }

  private wireEvents(camp: CampaignState, nodeId: string, owner: 'player' | 'enemy'): void {
    this.root.querySelectorAll<SVGGElement>('.ch-map-node').forEach((g) => {
      g.addEventListener('click', () => {
        soundSynth.playUiClick();
        this.selectedNodeId = g.dataset.nid || 'europa_hq';
        this.flashNotice = '';
        this.render();
      });
    });

    this.root.querySelector('#campGarageBtn')!.addEventListener('click', () => {
      soundSynth.playUiClick();
      this.cb.onOpenGarage();
    });

    this.root.querySelector('#campEndTurn')!.addEventListener('click', () => {
      soundSynth.playUiClick();
      endCampaignTurn(camp);
      this.flashNotice = '';
      this.cb.onCampaignMutated();
      this.render();
    });

    this.root.querySelector('#campNewGame')!.addEventListener('click', () => {
      if (!window.confirm('確定要重置並重新開始木星衛星戰役嗎？（你在晶片實驗室自訂的 AI 藍圖仍會保留）')) return;
      soundSynth.playUiClick();
      this.selectedNodeId = 'europa_hq';
      this.flashNotice = '';
      this.cb.onResetCampaign();
    });

    if (owner === 'player') {
      this.root.querySelector('#campQueueBuild')?.addEventListener('click', () => {
        const modelId = this.root.querySelector<HTMLSelectElement>('#campBuildModel')?.value || '';
        const r = queueProduction(camp, modelId, nodeId);
        this.flashNotice = r.ok ? '' : r.error || '下單失敗';
        soundSynth.playUiClick();
        this.cb.onCampaignMutated();
        this.render();
      });

      this.root.querySelectorAll<HTMLButtonElement>('.camp-cancel-prod').forEach((btn) => {
        btn.addEventListener('click', () => {
          const oid = btn.dataset.oid || '';
          const r = cancelProduction(camp, oid);
          this.flashNotice = r.ok ? `已取消生產排程，全額退還軍費 +${r.refunded} Cr！` : r.error || '取消失敗';
          soundSynth.playUiClick();
          this.cb.onCampaignMutated();
          this.render();
        });
      });

      this.root.querySelectorAll<HTMLButtonElement>('.camp-repair-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sqId = btn.dataset.sq || '';
          const r = repairSquadInstant(camp, sqId);
          this.flashNotice = r.ok ? '' : r.error || '維修失敗';
          soundSynth.playUiClick();
          this.cb.onCampaignMutated();
          this.render();
        });
      });

      this.root.querySelectorAll<HTMLButtonElement>('.camp-move-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sqId = btn.dataset.sq || '';
          const toId = btn.dataset.to || '';
          soundSynth.playUiClick();
          if (camp.nodes[toId]?.owner === 'enemy') {
            this.selectedNodeId = toId;
            this.flashNotice = '請於右側選擇「免費戰術演習」、「親自觀戰決戰」或「極速真實演算」發動攻擊！';
            this.render();
          } else {
            const r = moveSquadFriendly(camp, sqId, toId);
            this.flashNotice = r.ok ? '' : r.error || '調度失敗';
            if (r.ok) this.selectedNodeId = toId;
            this.cb.onCampaignMutated();
            this.render();
          }
        });
      });
    } else {
      const getSquadId = () => this.root.querySelector<HTMLSelectElement>('#campAttackSquad')?.value || '';
      const def = JUPITER_NODE_MAP[nodeId];

      this.root.querySelector('#campBtnDrill')?.addEventListener('click', () => {
        const r = buildEncounterForAttack(camp, getSquadId(), nodeId, 'drill');
        if (!r.ok || !r.encounter) {
          this.flashNotice = r.error || '無法演習';
          this.render();
          return;
        }
        soundSynth.playUiClick();
        this.cb.onLaunchLiveBattle(`🎯 戰術演習：${def.name}`, '免費模擬對戰（不扣血、不消耗行動力）', r.encounter);
      });

      this.root.querySelector('#campBtnLive')?.addEventListener('click', () => {
        const r = buildEncounterForAttack(camp, getSquadId(), nodeId, 'campaign');
        if (!r.ok || !r.encounter) {
          this.flashNotice = r.error || '無法開戰';
          this.render();
          return;
        }
        soundSynth.playUiClick();
        this.cb.onLaunchLiveBattle(`⚔️ 據點決戰：${def.name}`, '正式戰役結算（將套用真實戰損與據點控制權）', r.encounter);
      });

      this.root.querySelector('#campBtnAuto')?.addEventListener('click', () => {
        const r = buildEncounterForAttack(camp, getSquadId(), nodeId, 'campaign');
        if (!r.ok || !r.encounter) {
          this.flashNotice = r.error || '無法演算';
          this.render();
          return;
        }
        const t0 = performance.now();
        const res = resolveEncounterHeadless(camp, r.encounter);
        const ms = performance.now() - t0;
        soundSynth.playVictory(res.winner === 'player');
        this.flashNotice =
          res.winner === 'player'
            ? `⚡ 極速演算勝利（${ms.toFixed(1)}ms）：成功攻克「${def.name}」！我方存活 ${res.playerSurvivors} 機。`
            : `⚡ 極速演算失利（${ms.toFixed(1)}ms）：進攻「${def.name}」受挫，建議先修改 AI 晶片或增援後再戰！`;
        this.cb.onCampaignMutated();
        this.render();
      });
    }
  }
}
