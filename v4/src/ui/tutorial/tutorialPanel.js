const TUT_DONE_KEY = 'ch_remake_tut_done_v1';
class TutorialPanelController {
                   root             ;
                   cb                   ;
          completedIds             ;
          selectedId         = TUTORIAL_LESSONS[0].id;

  constructor(root             , cb                   ) {
    this.root = root;
    this.cb = cb;
    this.completedIds = this.loadCompleted();
    this.render();
  }

          loadCompleted()              {
    try {
      const raw = window.localStorage.getItem(TUT_DONE_KEY);
      if (!raw) return new Set();
      return new Set(JSON.parse(raw)            );
    } catch {
      return new Set();
    }
  }

         markCompleted(lessonId        )       {
    this.completedIds.add(lessonId);
    try {
      window.localStorage.setItem(TUT_DONE_KEY, JSON.stringify([...this.completedIds]));
    } catch {
      // Ignore restricted storage
    }
    this.render();
  }

         render()       {
    const lesson = TUTORIAL_LESSONS.find((l) => l.id === this.selectedId) || TUTORIAL_LESSONS[0];
    const doneCount = this.completedIds.size;
    const ch = CHASSIS_CATALOG[lesson.playerChassis];

    this.root.innerHTML = `
      <div class="ch-garage-grid">
        <aside class="ch-card ch-stack-sm">
          <div class="ch-row-between ch-divider-bottom">
            <h2 class="ch-h2">繁中實戰學院（5 堂必修課）</h2>
            <span class="ch-badge ch-mono">${doneCount} / ${TUTORIAL_LESSONS.length} 通關</span>
          </div>
          <div class="ch-meter">
            <div class="ch-meter-fill" style="width:${Math.round((doneCount / TUTORIAL_LESSONS.length) * 100)}%; background: var(--success, #22c55e);"></div>
          </div>
          <p class="ch-xs ch-muted" style="margin: 0;">
            專為當年被日英文勸退的玩家設計！從零學會瞄準、避牆、反飛彈、副程式與 3v3 集火。
          </p>
          <div id="tutList" class="ch-stack-sm">
            ${TUTORIAL_LESSONS.map((l) => {
              const done = this.completedIds.has(l.id);
              const sel = l.id === lesson.id;
              return `
                <button class="ch-list-item ${sel ? 'is-selected' : ''}" data-lid="${l.id}">
                  <div class="ch-row-between" style="width: 100%;">
                    <strong class="ch-xs">${done ? '✓ ' : ''}${l.title}</strong>
                    <span class="ch-badge ch-mono">${l.badge}</span>
                  </div>
                  <span class="ch-xs ch-muted ch-truncate" style="width: 100%;">${l.summary}</span>
                </button>
              `;
            }).join('')}
          </div>
        </aside>

        <section class="ch-card ch-stack">
          <div class="ch-row-between ch-divider-bottom">
            <div>
              <div class="ch-row" style="gap: 8px;">
                <h2 class="ch-h2">${lesson.title}</h2>
                <span class="ch-badge ch-mono">${lesson.badge}</span>
                ${this.completedIds.has(lesson.id) ? '<span class="ch-badge" style="color:var(--success,#22c55e);border-color:var(--success,#22c55e);">✓ 已通關</span>' : ''}
              </div>
              <p class="ch-xs ch-muted" style="margin: 4px 0 0;">${lesson.summary}</p>
            </div>
          </div>

          <div class="ch-team-box ch-stack-sm">
            <strong class="ch-xs">本課實作步驟</strong>
            <ol class="ch-xs" style="margin: 0; padding-left: 20px; display: grid; gap: 6px; line-height: 1.6;">
              ${lesson.steps.map((s) => `<li>${s}</li>`).join('')}
            </ol>
          </div>

          <div class="ch-insp-grid">
            <div class="ch-team-box ch-xs">
              <strong>我方指定測驗機體</strong>
              <div class="ch-muted">底盤：${ch.name} · 規模：${lesson.squadSize}v${lesson.squadSize}</div>
              <div class="ch-muted">實戰驗收時將使用你在「晶片實驗室」目前編輯中的 AI 程式！</div>
            </div>
            <div class="ch-team-box ch-xs">
              <strong>本課考官陣容</strong>
              ${lesson.enemies
                .map((e) => `<div class="ch-muted">• ${e.name}（${CHASSIS_CATALOG[e.chassisId].shortName}）</div>`)
                .join('')}
            </div>
          </div>

          <div class="ch-row" style="gap: 8px; padding-top: 6px;">
            <button id="tutLoadStarter" class="ch-btn ch-btn-primary">📝 載入本課練習題至晶片實驗室</button>
            <button id="tutLoadSol" class="ch-btn">💡 載入參考解答對照</button>
            <button id="tutRunTest" class="ch-btn" style="border-color: var(--success, #22c55e); color: var(--success, #22c55e);">▶ 以目前實驗室 AI 實戰驗收</button>
          </div>
        </section>
      </div>
    `;

    this.root.querySelectorAll                   ('#tutList button').forEach((b) => {
      b.addEventListener('click', () => {
        soundSynth.playUiClick();
        this.selectedId = b.dataset.lid || TUTORIAL_LESSONS[0].id;
        this.render();
      });
    });

    this.root.querySelector('#tutLoadStarter') .addEventListener('click', () => {
      soundSynth.playUiClick();
      this.cb.onLoadProgramToLab(lesson.buildStarter(), lesson);
    });

    this.root.querySelector('#tutLoadSol') .addEventListener('click', () => {
      soundSynth.playUiClick();
      this.cb.onLoadProgramToLab(lesson.buildSolution(), lesson);
    });

    this.root.querySelector('#tutRunTest') .addEventListener('click', () => {
      soundSynth.playUiClick();
      const prog = this.cb.getCurrentLabProgram();
      const players = Array.from({ length: lesson.squadSize }, (_, i) => ({
        id: `tut_p_${i}`,
        name: lesson.squadSize === 1 ? `學員機 ${ch.shortName}` : `學員 ${i + 1}號`,
        team: 'player'         ,
        chassisId: lesson.playerChassis,
        primaryWeapon: lesson.playerPrimary,
        secondaryWeapon: lesson.playerSecondary,
        program: prog
      }));
      const enemies = lesson.enemies.map((e, i) => ({
        id: `tut_e_${i}`,
        name: e.name,
        team: 'enemy'         ,
        chassisId: e.chassisId,
        primaryWeapon: e.primaryWeapon,
        secondaryWeapon: e.secondaryWeapon,
        auxModule: e.auxModule ?? 'none',
        armorType: e.armorType ?? 'standard',
        program: buildEnemyModularProgram(e),
        hpScale: e.hpScale
      }));
      const enc                  = {
        id: `tut_enc_${lesson.id}`,
        mode: 'drill',
        attackerSquadId: 'tut',
        fromNodeId: 'tut',
        targetNodeId: lesson.id,
        arenaId: lesson.arenaId,
        seed: 1000 + lesson.order * 111,
        playerUnits: players,
        enemyUnits: enemies
      };
      this.cb.onRunLessonBattle(enc, lesson.id);
    });
  }
}
