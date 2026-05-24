// ═══════════════════════════════════════════════════════════════
// BELOTE COINCHÉE — Contrôleur (fond photo, pas de canvas)
// ═══════════════════════════════════════════════════════════════
import { BeloteGame, getLegalMoves } from './game-logic.js';

const HUMAN = 2;
const VAL_ORDER = ['A','R','D','V','10','9','8','7'];
const BOT_DELAY = 900;

// Position des cartes jouées sur la table (joueur → placement)
const TRICK_POS = {
  0: { top:'4px',   left:'50%',  transform:'translateX(-50%)' },
  1: { top:'50%',   right:'4px', transform:'translateY(-50%)' },
  2: { bottom:'4px',left:'50%',  transform:'translateX(-50%)' },
  3: { top:'50%',   left:'4px',  transform:'translateY(-50%)' },
};

class BeloteUI {
  constructor() {
    this.game = new BeloteGame();
    this.selectedSuit  = null;
    this.bidPoints     = 80;
    this.processingBot = false;
    this.bidLabels     = {};
    this._displayedTrick = [];
    this._trickTimer     = null;

    this._playingCard = false;
    this._bindEvents();
    this._startClock();
    this._startHand();
  }

  // ── HORLOGE ────────────────────────────────────────────────────
  _startClock() {
    const el = document.getElementById('clock');
    const tick = () => {
      const d = new Date();
      el.textContent = String(d.getHours()).padStart(2,'0') + ':' +
                       String(d.getMinutes()).padStart(2,'0');
    };
    tick();
    setInterval(tick, 15000);
  }

  // ── EVENTS ─────────────────────────────────────────────────────
  _bindEvents() {
    document.getElementById('bid-minus').onclick = () => {
      this.bidPoints = Math.max(80, this.bidPoints - 10);
      document.getElementById('bid-value').textContent = this.bidPoints;
    };
    document.getElementById('bid-plus').onclick = () => {
      this.bidPoints = Math.min(250, this.bidPoints + 10);
      document.getElementById('bid-value').textContent = this.bidPoints;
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
      this.bidLabels[HUMAN] = pts + ' ' + this.selectedSuit;
      this.game.humanBid(pts, this.selectedSuit);
      this._afterAction();
    };
    document.getElementById('btn-pass').onclick = () => {
      this.bidLabels[HUMAN] = 'Passe';
      this.game.humanPass();
      this._afterAction();
    };
    document.getElementById('btn-contrer').onclick = () => {
      this.bidLabels[HUMAN] = 'Contré !';
      this.game.humanContrer();
      this._afterAction();
    };
    document.getElementById('btn-surcontrer').onclick = () => {
      this.bidLabels[HUMAN] = 'Surcontré !';
      this.game.humanSurcontrer();
      this._afterAction();
    };
    document.getElementById('btn-next').onclick = () => {
      this.game.newHand();
      this._startHand();
    };
  }

  _afterAction() {
    this._render();
    if (this.game.phase !== 'scoring' && !this.processingBot) this._checkTurn();
  }

  // ── DÉMARRAGE MANCHE ───────────────────────────────────────────
  _startHand() {
    this.selectedSuit = null;
    this.bidPoints    = 80;
    this.bidLabels    = {};
    this._displayedTrick = [];
    if (this._trickTimer) clearTimeout(this._trickTimer);

    document.getElementById('scoring-panel').classList.add('hidden');
    document.getElementById('bid-value').textContent = '80';
    document.querySelectorAll('.suit-btn').forEach(b => b.classList.remove('selected'));
    document.getElementById('btn-bid').disabled = true;

    this._render();
    this._checkTurn();
  }

  // ── RENDER ─────────────────────────────────────────────────────
  _render() {
    this._renderScore();
    this._renderTrump();
    this._renderCharacters();
    this._renderHumanCards();
    this._renderTrickZone();
    this._renderBidPanel();
    this._renderTurnPill();
    this._renderScoring();
  }

  _renderScore() {
    document.getElementById('sc-nous').textContent = this.game.totalScores[0];
    document.getElementById('sc-eux').textContent  = this.game.totalScores[1];
  }

  _renderTrump() {
    const badge = document.getElementById('trump-badge');
    const bid   = this.game.bid;
    if (bid && this.game.phase === 'playing') {
      const isRed = bid.suit === '♥' || bid.suit === '♦';
      badge.classList.remove('hidden');
      const si = document.getElementById('trump-suit-icon');
      si.textContent  = bid.suit;
      si.className    = isRed ? 'suit-red' : '';
      document.getElementById('trump-pts-val').textContent = bid.points + ' pts';
    } else {
      badge.classList.add('hidden');
    }
  }

  _renderCharacters() {
    const g = this.game;
    [0, 1, 3].forEach(i => {
      const cl = document.getElementById('cl-' + i);
      const isActive =
        (g.phase === 'bidding' && g.bidding.currentPlayer === i && !g.bidding.complete) ||
        (g.phase === 'playing'  && g.currentPlayer === i);

      cl.classList.toggle('active', isActive);
      document.getElementById('count-' + i).textContent = g.hands[i].length;
      document.getElementById('bid-'   + i).textContent = this.bidLabels[i] || '';

      const th = document.getElementById('think-' + i);
      th.classList.toggle('hidden', !isActive);
    });
  }

  _renderHumanCards() {
    const g         = this.game;
    const container = document.getElementById('human-cards');
    const hand      = g.hands[HUMAN];
    const trump     = g.trump;

    const legal = (g.phase === 'playing' && g.currentPlayer === HUMAN)
      ? getLegalMoves(hand, g.currentTrick, trump) : [];
    const legalIds = new Set(legal.map(c => c.suit + c.value));

    const suitOrder = trump
      ? [trump, ...['♠','♥','♦','♣'].filter(s => s !== trump)]
      : ['♠','♥','♦','♣'];

    const sorted = [...hand].sort((a, b) => {
      const sd = suitOrder.indexOf(a.suit) - suitOrder.indexOf(b.suit);
      return sd !== 0 ? sd : VAL_ORDER.indexOf(a.value) - VAL_ORDER.indexOf(b.value);
    });

    container.innerHTML = '';
    const n = sorted.length;
    if (!n) return;

    // Positions des 8 emplacements de carte dans l'image originale (816 × 160)
    // Mesurées visuellement sur l'image agrandie (coin sup-gauche de chaque carte)
    const ALL_SLOTS = [
      { x:  32, y:  88, a: -29 },
      { x: 112, y:  62, a: -20 },
      { x: 198, y:  36, a: -12 },
      { x: 288, y:  16, a:  -4 },
      { x: 378, y:   8, a:   3 },
      { x: 462, y:  13, a:  10 },
      { x: 544, y:  33, a:  18 },
      { x: 622, y:  58, a:  26 },
    ];

    // Dimensions d'une carte dans l'image originale
    const IMG_CARD_W = 82;   // px dans l'image 816×160
    const IMG_CARD_H = 115;  // px dans l'image 816×160

    // Échelle : rapport entre la largeur affichée et la largeur originale
    const scale = (container.offsetWidth || window.innerWidth) / 816;

    // Taille de base de la carte dans le DOM (pour em des textes)
    const cardW = Math.round(IMG_CARD_W * scale);
    const cardH = Math.round(IMG_CARD_H * scale);

    // Sélectionner les slots centrés sur n cartes
    const startIdx = Math.floor((8 - n) / 2);
    const slots    = ALL_SLOTS.slice(startIdx, startIdx + n);

    slots.forEach((slot, i) => {
      const card    = sorted[i];
      const isLegal = legalIds.has(card.suit + card.value);
      const isRed   = card.suit === '♥' || card.suit === '♦';

      const px = Math.round(slot.x * scale);
      const py = Math.round(slot.y * scale);

      const el = document.createElement('div');
      el.className = 'hand-card' + (isLegal ? ' playable' : ' dim') + (isRed ? ' red' : '');
      el.style.cssText =
        'left:'        + px      + 'px;' +
        'top:'         + py      + 'px;' +
        'width:'       + cardW   + 'px;' +
        'height:'      + cardH   + 'px;' +
        'font-size:'   + Math.round(cardW * 0.18) + 'px;' +
        'transform:rotate(' + slot.a + 'deg);' +
        'z-index:'     + i + ';';

      el.innerHTML =
        '<div class="card-inner">' +
          '<div class="card-tl">' +
            '<div class="card-val">'    + card.value + '</div>' +
            '<div class="card-suit-s">' + card.suit  + '</div>' +
          '</div>' +
          '<div class="card-center">' + card.suit + '</div>' +
          '<div class="card-br">' +
            '<div class="card-val">'    + card.value + '</div>' +
            '<div class="card-suit-s">' + card.suit  + '</div>' +
          '</div>' +
        '</div>';

      if (isLegal) {
        el.onmouseenter = () => {
          el.style.transform = 'rotate(' + slot.a + 'deg) translateY(-20px)';
          el.style.zIndex    = '99';
        };
        el.onmouseleave = () => {
          el.style.transform = 'rotate(' + slot.a + 'deg)';
          el.style.zIndex    = String(i);
        };
        el.onclick = () => {
          if (this._playingCard) return;
          this._playingCard = true;
          el.style.transition    = 'transform 0.28s ease-in, opacity 0.28s ease-in';
          el.style.transform     = 'rotate(' + (slot.a * 0.1) + 'deg) translateY(-340px) scale(0.6)';
          el.style.opacity       = '0';
          el.style.zIndex        = '200';
          el.style.pointerEvents = 'none';
          setTimeout(() => {
            this._playingCard = false;
            this._playCard(HUMAN, card);
            this._afterAction();
          }, 280);
        };
      }
      container.appendChild(el);
    });
  }

  _renderTrickZone() {
    const zone = document.getElementById('trick-zone');
    zone.innerHTML = '';

    const plays = this.game.currentTrick.length > 0
      ? this.game.currentTrick
      : this._displayedTrick;

    plays.forEach(play => {
      const card  = play.card;
      const isRed = card.suit === '♥' || card.suit === '♦';
      const pos   = TRICK_POS[play.playerIndex] || {};

      const el = document.createElement('div');
      el.className = 'trick-card' + (isRed ? ' red' : '');
      Object.assign(el.style, { position:'absolute' }, pos);
      el.innerHTML = '<div class="tc-val">' + card.value + '</div>' +
                     '<div class="tc-suit">' + card.suit + '</div>';
      zone.appendChild(el);
    });

    const counter = document.getElementById('trick-counter');
    const n = this.game.completedTricks.length;
    if (n > 0) {
      counter.classList.remove('hidden');
      counter.textContent = 'PLI ' + n + ' / 8';
    } else {
      counter.classList.add('hidden');
    }
  }

  _renderBidPanel() {
    const g      = this.game;
    const panel  = document.getElementById('bid-panel');
    const myTurn = g.phase === 'bidding'
                && g.bidding.currentPlayer === HUMAN
                && !g.bidding.complete;
    panel.classList.toggle('hidden', !myTurn);

    if (myTurn) {
      const vals = g.bidding.validValues();
      if (!vals.includes(this.bidPoints)) {
        this.bidPoints = vals[0] ?? 80;
        document.getElementById('bid-value').textContent = this.bidPoints;
      }
      document.getElementById('btn-contrer').classList.toggle('hidden', !g.bidding.canContrer(HUMAN));
      document.getElementById('btn-surcontrer').classList.toggle('hidden', !g.bidding.canSurcontrer(HUMAN));
    }
  }

  _renderTurnPill() {
    const pill = document.getElementById('turn-pill');
    pill.classList.toggle('hidden',
      !(this.game.phase === 'playing' && this.game.currentPlayer === HUMAN));
  }

  _renderScoring() {
    const panel = document.getElementById('scoring-panel');
    if (this.game.phase !== 'scoring') { panel.classList.add('hidden'); return; }
    panel.classList.remove('hidden');

    const bid     = this.game.bid;
    const bidTeam = bid ? bid.playerIndex % 2 : 0;
    const made    = bid ? this.game.handScores[bidTeam] >= bid.points : false;

    document.getElementById('scoring-body').innerHTML =
      '<div class="sc-header">' + (made ? '✔ Contrat réussi !' : '✘ Chute !') + '</div>' +
      '<div class="sc-line">Nous : ' + this.game.totalScores[0] + ' pts</div>' +
      '<div class="sc-line">Eux  : ' + this.game.totalScores[1] + ' pts</div>' +
      (this.game.isOver
        ? '<div class="sc-win">' + (this.game.totalScores[0] >= 1000 ? 'NOUS GAGNONS !' : 'ILS GAGNENT !') + '</div>'
        : '');
  }

  // ── ACTIONS JOUEUR ─────────────────────────────────────────────
  _humanPlayCard(card) {
    if (this.game.phase !== 'playing' || this.game.currentPlayer !== HUMAN) return;
    this._playCard(HUMAN, card);
    this._afterAction();
  }

  _playCard(playerIndex, card) {
    const prevCount = this.game.completedTricks.length;
    this.game.playCard(playerIndex, card);

    if (this.game.completedTricks.length > prevCount) {
      const last = this.game.completedTricks[this.game.completedTricks.length - 1];
      this._displayedTrick = last.plays;
      if (this._trickTimer) clearTimeout(this._trickTimer);
      this._trickTimer = setTimeout(() => {
        this._displayedTrick = [];
        this._render();
      }, 1400);
    }
  }

  // ── TOUR BOTS ──────────────────────────────────────────────────
  _checkTurn() {
    if (this.processingBot) return;
    const g = this.game;
    if (g.phase === 'bidding' && !g.bidding.complete && g.bidding.currentPlayer !== HUMAN) {
      this._botBid();
    } else if (g.phase === 'playing' && g.currentPlayer !== HUMAN) {
      this._botPlay();
    }
  }

  _botBid() {
    const cp = this.game.bidding.currentPlayer;
    this.processingBot = true;
    setTimeout(() => {
      this.game.botBid(cp);
      const bid = this.game.bidding.currentBid;
      this.bidLabels[cp] = (bid && bid.playerIndex === cp)
        ? bid.points + ' ' + bid.suit : 'Passe';
      this.processingBot = false;
      this._render();
      this._checkTurn();
    }, BOT_DELAY);
  }

  _botPlay() {
    const cp = this.game.currentPlayer;
    this.processingBot = true;
    setTimeout(() => {
      const card = this.game.botPlay(cp);
      if (!card) { this.processingBot = false; return; }

      const prevCount = this.game.completedTricks.length;
      this._playCard(cp, card);
      const trickEnded = this.game.completedTricks.length > prevCount;

      this.processingBot = false;
      this._render();

      if (this.game.phase === 'scoring') return;
      if (trickEnded) setTimeout(() => this._checkTurn(), 1500);
      else this._checkTurn();
    }, BOT_DELAY);
  }
}

window.addEventListener('DOMContentLoaded', () => { new BeloteUI(); });
