// ═══════════════════════════════════════════════════════════════
// UI OVERLAY — HTML/CSS au-dessus du canvas Three.js
// ═══════════════════════════════════════════════════════════════
import { BeloteGame, SuitArr, getLegalMoves } from './game-logic.js';
import { CasinoScene } from './scene.js';

const NAMES = ['Fabienne', 'Serge', 'Sylvain', 'Linda'];
const HUMAN = 2;

export class GameUI {
  constructor() {
    this.game = new BeloteGame();
    this.scene = new CasinoScene(document.getElementById('canvas3d'));
    this.selectedSuit = null;
    this.botDelay = 900; // ms
    this.processingBot = false;

    this._buildOverlay();
    this._startLoop();
    this._startHand();
  }

  // ── BOUCLE D'ANIMATION ─────────────────────────────────────────
  _startLoop() {
    const loop = () => {
      requestAnimationFrame(loop);
      this.scene.render();
    };
    loop();
  }

  // ── CONSTRUCTION UI ────────────────────────────────────────────
  _buildOverlay() {
    const ov = document.getElementById('overlay');
    ov.innerHTML = `
      <!-- Score haut-droite -->
      <div id="score-panel">
        <div class="score-label">VERS 1000</div>
        <div class="score-row">
          <div class="score-team">
            <span class="score-name">NOUS</span>
            <span class="score-num" id="sc-ns">0</span>
          </div>
          <div class="score-sep"></div>
          <div class="score-team">
            <span class="score-name">EUX</span>
            <span class="score-num" id="sc-eo">0</span>
          </div>
        </div>
      </div>

      <!-- Badge atout -->
      <div id="trump-badge" style="display:none"></div>

      <!-- Labels joueurs -->
      <div id="label-nord"  class="player-label" data-pos="nord"></div>
      <div id="label-est"   class="player-label" data-pos="est"></div>
      <div id="label-ouest" class="player-label" data-pos="ouest"></div>

      <!-- Pli en cours indicator -->
      <div id="trick-info"></div>

      <!-- Panel enchères (affiché pendant bidding) -->
      <div id="bid-panel" style="display:none">
        <div class="bid-title">Vos enchères</div>
        <div class="bid-points-row">
          <button class="bid-btn" id="bid-minus">−</button>
          <span id="bid-value">80</span>
          <button class="bid-btn" id="bid-plus">+</button>
        </div>
        <div class="bid-suits">
          <button class="suit-btn" data-suit="♠">♠</button>
          <button class="suit-btn red" data-suit="♥">♥</button>
          <button class="suit-btn red" data-suit="♦">♦</button>
          <button class="suit-btn" data-suit="♣">♣</button>
        </div>
        <div class="bid-actions">
          <button id="btn-bid" class="action-btn gold" disabled>Annoncer</button>
          <button id="btn-pass" class="action-btn">Passer</button>
          <button id="btn-contrer" class="action-btn red" style="display:none">Contrer</button>
          <button id="btn-surcontrer" class="action-btn red" style="display:none">Surcontrer</button>
        </div>
      </div>

      <!-- Tour du joueur -->
      <div id="turn-pill" style="display:none">● À TOI DE JOUER</div>

      <!-- Cartes du joueur (bas de l'écran) -->
      <div id="human-cards"></div>

      <!-- Belote / Rebelote -->
      <div id="belote-btn" style="display:none">
        <button class="action-btn gold" id="btn-belote">Belote !</button>
      </div>

      <!-- Fin de manche -->
      <div id="scoring-panel" style="display:none">
        <div id="scoring-content"></div>
        <button class="action-btn gold" id="btn-next">Manche suivante →</button>
      </div>
    `;

    this._bindBidPanel();
  }

  _bindBidPanel() {
    this.bidPoints = 80;

    document.getElementById('bid-minus').onclick = () => {
      this.bidPoints = Math.max(80, this.bidPoints - 10);
      this._updateBidValue();
    };
    document.getElementById('bid-plus').onclick = () => {
      this.bidPoints = Math.min(250, this.bidPoints + 10);
      this._updateBidValue();
    };

    document.querySelectorAll('.suit-btn').forEach(btn => {
      btn.onclick = () => {
        document.querySelectorAll('.suit-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        this.selectedSuit = btn.dataset.suit;
        document.getElementById('btn-bid').disabled = false;
      };
    });

    document.getElementById('btn-bid').onclick = () => {
      if (!this.selectedSuit) return;
      const vals = this.game.bidding.validValues();
      const pts = vals.includes(this.bidPoints) ? this.bidPoints : vals[0];
      this.game.humanBid(pts, this.selectedSuit);
      this._afterHumanAction();
    };

    document.getElementById('btn-pass').onclick = () => {
      this.game.humanPass();
      this._afterHumanAction();
    };

    document.getElementById('btn-contrer').onclick = () => {
      this.game.humanContrer();
      this._afterHumanAction();
    };

    document.getElementById('btn-surcontrer').onclick = () => {
      this.game.humanSurcontrer();
      this._afterHumanAction();
    };

    document.getElementById('btn-next')?.addEventListener('click', () => {
      this.game.newHand();
      document.getElementById('scoring-panel').style.display = 'none';
      this._startHand();
    });
  }

  _updateBidValue() {
    document.getElementById('bid-value').textContent = this.bidPoints;
  }

  // ── DÉMARRAGE MANCHE ───────────────────────────────────────────
  _startHand() {
    this.selectedSuit = null;
    this.bidPoints = 80;
    this._updateBidValue();
    document.querySelectorAll('.suit-btn').forEach(b => b.classList.remove('selected'));
    document.getElementById('btn-bid').disabled = true;
    this._render();
    this._checkTurn();
  }

  // ── RENDU UI ───────────────────────────────────────────────────
  _render() {
    this._renderScore();
    this._renderTrump();
    this._renderPlayerLabels();
    this._renderHumanCards();
    this._renderTrickCards();
    this._renderBidPanel();
    this._renderTurnPill();
    this._renderScoringPanel();
  }

  _renderScore() {
    document.getElementById('sc-ns').textContent = this.game.totalScores[0];
    document.getElementById('sc-eo').textContent = this.game.totalScores[1];
  }

  _renderTrump() {
    const badge = document.getElementById('trump-badge');
    const bid = this.game.bid;
    if (bid && this.game.phase === 'playing') {
      const isRed = bid.suit === '♥' || bid.suit === '♦';
      badge.style.display = 'flex';
      badge.innerHTML = `<span class="trump-label">ATOUT</span>
        <span class="trump-suit ${isRed ? 'red' : ''}">${bid.suit}</span>
        <span class="trump-pts">${bid.points}</span>`;
    } else {
      badge.style.display = 'none';
    }
  }

  _renderPlayerLabels() {
    const g = this.game;
    const bids = g.bidding;
    const positions = { 0: 'nord', 1: 'est', 3: 'ouest' };

    for (const [idx, pos] of Object.entries(positions)) {
      const i = parseInt(idx);
      const el = document.getElementById(`label-${pos}`);
      const isAct = (g.phase === 'bidding' && bids.currentPlayer === i) ||
                    (g.phase === 'playing' && g.currentPlayer === i);
      const bidLabel = this._getBidLabel(i);
      el.className = `player-label ${isAct ? 'active' : ''}`;
      el.innerHTML = `
        <span class="pl-name">${NAMES[i]}</span>
        ${bidLabel ? `<span class="pl-bid">${bidLabel}</span>` : ''}
        ${g.game?.dealer === i ? '<span class="pl-dealer">D</span>' : ''}
      `;
    }
  }

  _getBidLabel(playerIndex) {
    if (!this.bidLabels) this.bidLabels = {};
    return this.bidLabels[playerIndex] ?? '';
  }

  _setBidLabel(playerIndex, label) {
    if (!this.bidLabels) this.bidLabels = {};
    this.bidLabels[playerIndex] = label;
  }

  _renderHumanCards() {
    const container = document.getElementById('human-cards');
    const hand = this.game.hands[HUMAN];
    const legal = this.game.phase === 'playing' && this.game.currentPlayer === HUMAN
      ? getLegalMoves(hand, this.game.currentTrick, this.game.trump)
      : [];
    const legalIds = new Set(legal.map(c => c.suit + c.value));

    // Trier: atout d'abord, puis par suit, puis valeur
    const trump = this.game.trump;
    const suitOrder = trump
      ? [trump, ...['♠','♥','♦','♣'].filter(s => s !== trump)]
      : ['♠','♥','♦','♣'];
    const valOrder = ['A','R','D','V','10','9','8','7'];
    const sorted = [...hand].sort((a, b) => {
      const sd = suitOrder.indexOf(a.suit) - suitOrder.indexOf(b.suit);
      if (sd !== 0) return sd;
      return valOrder.indexOf(a.value) - valOrder.indexOf(b.value);
    });

    container.innerHTML = '';
    const n = sorted.length;
    sorted.forEach((card, i) => {
      const id = card.suit + card.value;
      const isLegal = legalIds.has(id);
      const isRed = card.suit === '♥' || card.suit === '♦';

      const el = document.createElement('div');
      el.className = `hand-card ${isLegal ? 'playable' : 'dim'} ${isRed ? 'red' : ''}`;
      el.style.setProperty('--i', i);
      el.style.setProperty('--n', n);
      el.innerHTML = `
        <div class="card-inner">
          <div class="card-tl">
            <div class="card-val">${card.value}</div>
            <div class="card-suit">${card.suit}</div>
          </div>
          <div class="card-center">${card.suit}</div>
          <div class="card-br">
            <div class="card-val">${card.value}</div>
            <div class="card-suit">${card.suit}</div>
          </div>
        </div>`;

      if (isLegal) {
        el.onclick = () => this._humanPlayCard(card);
      }
      container.appendChild(el);
    });
  }

  _renderTrickCards() {
    this.scene.setTrickCards(this.game.currentTrick);
    // Trick info
    const info = document.getElementById('trick-info');
    const n = this.game.completedTricks.length;
    info.textContent = n > 0 ? `PLI ${n} / 8` : '';
  }

  _renderBidPanel() {
    const panel = document.getElementById('bid-panel');
    const isHumanBidTurn = this.game.phase === 'bidding' &&
                           this.game.bidding.currentPlayer === HUMAN &&
                           !this.game.bidding.complete;
    panel.style.display = isHumanBidTurn ? 'flex' : 'none';

    if (isHumanBidTurn) {
      const vals = this.game.bidding.validValues();
      if (!vals.includes(this.bidPoints)) this.bidPoints = vals[0] ?? 80;
      this._updateBidValue();
      document.getElementById('btn-contrer').style.display =
        this.game.bidding.canContrer(HUMAN) ? 'block' : 'none';
      document.getElementById('btn-surcontrer').style.display =
        this.game.bidding.canSurcontrer(HUMAN) ? 'block' : 'none';
    }
  }

  _renderTurnPill() {
    const pill = document.getElementById('turn-pill');
    pill.style.display = this.game.phase === 'playing' &&
      this.game.currentPlayer === HUMAN ? 'block' : 'none';
  }

  _renderScoringPanel() {
    const panel = document.getElementById('scoring-panel');
    if (this.game.phase !== 'scoring') { panel.style.display = 'none'; return; }
    panel.style.display = 'flex';
    const bid = this.game.bid;
    const bidTeam = bid ? bid.playerIndex % 2 : -1;
    const made = bid ? this.game.handScores[bidTeam] >= bid.points : false;
    document.getElementById('scoring-content').innerHTML = `
      <div class="sc-header">${made ? '✅ Contrat réussi' : '❌ Chute !'}</div>
      <div class="sc-line">NS : ${this.game.totalScores[0]} pts</div>
      <div class="sc-line">EO : ${this.game.totalScores[1]} pts</div>
      ${this.game.isOver
        ? `<div class="sc-win">🏆 ${this.game.totalScores[0] >= 1000 ? 'NOUS' : 'EUX'} GAGNONS !</div>`
        : ''}
    `;
  }

  // ── ACTIONS JOUEUR ─────────────────────────────────────────────
  _humanPlayCard(card) {
    if (this.game.phase !== 'playing' || this.game.currentPlayer !== HUMAN) return;
    this.game.playCard(HUMAN, card);
    this._setBidLabel(HUMAN, '');
    this.scene.animateCardPlay(HUMAN, card);
    this._afterHumanAction();
  }

  _afterHumanAction() {
    this._render();
    if (this.game.phase === 'scoring') return;
    if (!this.processingBot) this._checkTurn();
  }

  // ── TOUR DES BOTS ──────────────────────────────────────────────
  _checkTurn() {
    if (this.processingBot) return;
    const g = this.game;
    if (g.phase === 'bidding') {
      if (!g.bidding.complete && g.bidding.currentPlayer !== HUMAN) {
        this._botBidStep();
      }
    } else if (g.phase === 'playing') {
      if (g.currentPlayer !== HUMAN) {
        this._botPlayStep();
      }
    }
  }

  _botBidStep() {
    this.processingBot = true;
    const cp = this.game.bidding.currentPlayer;
    setTimeout(() => {
      this.game.botBid(cp);
      const bid = this.game.bidding.bids?.[cp];
      if (this.game.bidding.currentBid?.playerIndex === cp) {
        const b = this.game.bidding.currentBid;
        this._setBidLabel(cp, `${b.points} ${b.suit}`);
      } else {
        this._setBidLabel(cp, 'Passe');
      }
      this.processingBot = false;
      this._render();
      this._checkTurn();
    }, this.botDelay);
  }

  _botPlayStep() {
    const cp = this.game.currentPlayer;
    this.processingBot = true;
    this.scene.setActivePlayer(cp);
    setTimeout(() => {
      const card = this.game.botPlay(cp);
      if (card) {
        const prevWinner = this.game.trickWinner;
        this.game.playCard(cp, card);
        this.scene.animateCardPlay(cp, card);
        const wasEnd = this.game.phase === 'scoring';

        this.processingBot = false;
        this._render();

        if (this.game.trickWinner !== null && this.game.currentTrick.length === 0 && !wasEnd) {
          // Pause fin de pli
          setTimeout(() => {
            this._checkTurn();
          }, 1400);
        } else if (!wasEnd) {
          this._checkTurn();
        }
      } else {
        this.processingBot = false;
      }
    }, this.botDelay);
  }
}
