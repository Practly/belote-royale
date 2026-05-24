// ═══════════════════════════════════════════════════════════════
// BELOTE COINCHÉE — Logique de jeu (portage depuis Dart)
// ═══════════════════════════════════════════════════════════════

export const Suit = { PIQUE: '♠', COEUR: '♥', CARREAU: '♦', TREFLE: '♣' };
export const SuitArr = ['♠', '♥', '♦', '♣'];
export const SuitIsRed = { '♠': false, '♥': true, '♦': true, '♣': false };

export const Val = { A:'A', R:'R', D:'D', V:'V', T:'10', N:'9', H:'8', S:'7' };
export const ValArr = ['A','R','D','V','10','9','8','7'];

export function makeCard(suit, value) { return { suit, value }; }
export function cardId(c) { return c.suit + c.value; }

function shuffled(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function makeDeck() {
  const deck = [];
  for (const s of SuitArr) for (const v of ValArr) deck.push(makeCard(s, v));
  return deck;
}

// ── Points & Force ──────────────────────────────────────────
const TRUMP_PTS  = { 'V':20, '9':14, 'A':11, '10':10, 'R':4, 'D':3, '8':0, '7':0 };
const NORMAL_PTS = { 'A':11, '10':10, 'R':4, 'D':3, 'V':2, '9':0, '8':0, '7':0 };
const TRUMP_STR  = ['V','9','A','10','R','D','8','7'];
const NORMAL_STR = ['A','10','R','D','V','9','8','7'];

export function cardPoints(card, trump) {
  return card.suit === trump ? (TRUMP_PTS[card.value] ?? 0) : (NORMAL_PTS[card.value] ?? 0);
}
export function cardStrength(card, trump, leadSuit) {
  if (card.suit === trump) return 100 + TRUMP_STR.indexOf(card.value);
  if (card.suit === leadSuit) return 50 + NORMAL_STR.indexOf(card.value);
  return 0;
}

function trickWinner(plays, trump) {
  let best = plays[0];
  for (let i = 1; i < plays.length; i++) {
    const c = plays[i].card, b = best.card;
    const lead = plays[0].card.suit;
    const cs = cardStrength(c, trump, lead);
    const bs = cardStrength(b, trump, lead);
    if (cs > bs) best = plays[i];
  }
  return best.playerIndex;
}

// ── Legal moves ──────────────────────────────────────────────
export function getLegalMoves(hand, trick, trump) {
  if (trick.length === 0) return [...hand];
  const lead = trick[0].card.suit;
  const sameSuit = hand.filter(c => c.suit === lead);
  if (lead === trump) {
    if (sameSuit.length === 0) return [...hand];
    const winStr = Math.max(...trick.map(p => cardStrength(p.card, trump, lead)));
    const higher = sameSuit.filter(c => cardStrength(c, trump, lead) > winStr);
    return higher.length > 0 ? higher : sameSuit;
  }
  if (sameSuit.length > 0) return sameSuit;
  const trumpCards = hand.filter(c => c.suit === trump);
  return trumpCards.length > 0 ? trumpCards : [...hand];
}

// ── Bidding Engine ────────────────────────────────────────────
export class BiddingEngine {
  constructor() {
    this.bids = [];
    this.currentBid = null;
    this.currentPlayer = 0;
    this.passCount = 0;
    this.complete = false;
    this.dealer = 0;
  }

  start(dealer) {
    this.dealer = dealer;
    this.currentPlayer = (dealer + 1) % 4;
    this.bids = [];
    this.currentBid = null;
    this.passCount = 0;
    this.complete = false;
  }

  validValues() {
    const min = this.currentBid ? this.currentBid.points + 10 : 80;
    const vals = [];
    for (let v = min; v <= 160; v += 10) vals.push(v);
    vals.push(250); // capot
    return vals;
  }

  canContrer(player) {
    if (!this.currentBid) return false;
    return this.currentBid.playerIndex % 2 !== player % 2 && !this.currentBid.contree;
  }
  canSurcontrer(player) {
    if (!this.currentBid) return false;
    return this.currentBid.contree && !this.currentBid.surcontree &&
           this.currentBid.playerIndex % 2 === player % 2;
  }

  bid(player, points, suit) {
    this.currentBid = { playerIndex: player, points, suit, contree: false, surcontree: false };
    this.passCount = 0;
    this.currentPlayer = (player + 1) % 4;
  }

  pass(player) {
    this.passCount++;
    this.currentPlayer = (player + 1) % 4;
    if (this.passCount >= 4 || (this.currentBid && this.passCount >= 3)) {
      this.complete = true;
    }
  }

  contrer(player) {
    if (!this.currentBid) return;
    this.currentBid.contree = true;
    this.passCount = 0;
    this.currentPlayer = (player + 1) % 4;
  }

  surcontrer(player) {
    if (!this.currentBid) return;
    this.currentBid.surcontree = true;
    this.passCount = 0;
    this.currentPlayer = (player + 1) % 4;
  }
}

// ── Belote Game ───────────────────────────────────────────────
export class BeloteGame {
  constructor() {
    this.totalScores = [0, 0]; // [NS, EO]
    this.winScore = 1000;
    this.newHand();
  }

  newHand() {
    this.dealer = typeof this.dealer === 'number' ? (this.dealer + 1) % 4 : 0;
    const deck = shuffled(makeDeck());
    this.hands = [
      deck.slice(0, 8),
      deck.slice(8, 16),
      deck.slice(16, 24),
      deck.slice(24, 32),
    ];
    this.bidding = new BiddingEngine();
    this.bidding.start(this.dealer);
    this.phase = 'bidding'; // bidding | playing | scoring
    this.currentTrick = [];
    this.completedTricks = [];
    this.currentPlayer = this.bidding.currentPlayer;
    this.trickWinner = null;
    this.handScores = [0, 0];
  }

  get trump() { return this.bidding.currentBid?.suit ?? null; }
  get bid()   { return this.bidding.currentBid; }

  // Bidding actions
  humanBid(points, suit) {
    this.bidding.bid(2, points, suit);
    this.currentPlayer = this.bidding.currentPlayer;
    if (this.bidding.complete) this._startPlaying();
  }
  humanPass() {
    this.bidding.pass(2);
    this.currentPlayer = this.bidding.currentPlayer;
    if (this.bidding.complete) this._startPlaying();
  }
  humanContrer() {
    this.bidding.contrer(2);
    this.currentPlayer = this.bidding.currentPlayer;
  }
  humanSurcontrer() {
    this.bidding.surcontrer(2);
    this.currentPlayer = this.bidding.currentPlayer;
  }

  botBid(playerIndex) {
    const hand = this.hands[playerIndex];
    const vals = this.bidding.validValues();
    let best = 0, bestSuit = null;
    for (const s of SuitArr) {
      let score = 0;
      for (const c of hand) {
        if (c.suit === s) {
          if (c.value === 'V') score += 5;
          else if (c.value === '9') score += 3;
          else if (c.value === 'A') score += 2;
          else if (c.value === '10') score += 1;
        } else if (c.value === 'A') score += 1;
      }
      if (score > best) { best = score; bestSuit = s; }
    }
    if (best >= 5 && bestSuit && !this.bidding.currentBid && vals.includes(80)) {
      this.bidding.bid(playerIndex, 80, bestSuit);
    } else {
      this.bidding.pass(playerIndex);
    }
    this.currentPlayer = this.bidding.currentPlayer;
    if (this.bidding.complete) this._startPlaying();
  }

  _startPlaying() {
    if (!this.bidding.currentBid) { this.newHand(); return; }
    this.phase = 'playing';
    this.currentPlayer = (this.dealer + 1) % 4;
  }

  playCard(playerIndex, card) {
    this.hands[playerIndex] = this.hands[playerIndex].filter(c => cardId(c) !== cardId(card));
    this.currentTrick.push({ playerIndex, card });

    if (this.currentTrick.length === 4) {
      const winner = trickWinner(this.currentTrick, this.trump);
      this.trickWinner = winner;
      let pts = this.currentTrick.reduce((s, p) => s + cardPoints(p.card, this.trump), 0);
      if (this.completedTricks.length === 7) pts += 10; // dernier pli
      const team = winner % 2; // 0=NS, 1=EO
      this.handScores[team] += pts;
      this.completedTricks.push({ plays: [...this.currentTrick], winner, pts });
      this.currentTrick = [];
      this.currentPlayer = winner;

      if (this.completedTricks.length === 8) {
        this._scoreHand();
      }
    } else {
      this.currentPlayer = (playerIndex + 1) % 4;
    }
    return this.trickWinner;
  }

  _scoreHand() {
    const bid = this.bidding.currentBid;
    if (!bid) return;
    const bidTeam = bid.playerIndex % 2;
    const defTeam = 1 - bidTeam;
    const made = this.handScores[bidTeam] >= bid.points;
    const multi = bid.surcontree ? 4 : bid.contree ? 2 : 1;
    if (made) {
      this.totalScores[bidTeam] += this.handScores[bidTeam] * multi;
      this.totalScores[defTeam] += this.handScores[defTeam] * multi;
    } else {
      this.totalScores[defTeam] += (bid.points + this.handScores[defTeam]) * multi;
    }
    this.phase = 'scoring';
  }

  get isOver() { return this.totalScores[0] >= this.winScore || this.totalScores[1] >= this.winScore; }

  botPlay(playerIndex) {
    const legal = getLegalMoves(this.hands[playerIndex], this.currentTrick, this.trump);
    if (!legal.length) return null;
    // Expert: joue la plus forte si le partenaire ne gagne pas
    const partner = (playerIndex + 2) % 4;
    if (this.currentTrick.length > 0) {
      const curWinner = trickWinner(this.currentTrick.concat([{playerIndex,card:legal[0]}]), this.trump);
      if (this.currentTrick.some(p => p.playerIndex === partner)) {
        const partnerWins = trickWinner(this.currentTrick, this.trump) === partner;
        if (partnerWins) {
          legal.sort((a,b) => cardPoints(a, this.trump) - cardPoints(b, this.trump));
          return legal[0]; // défausser le moins précieux
        }
      }
    }
    legal.sort((a,b) => cardStrength(b, this.trump, this.currentTrick[0]?.card.suit) -
                        cardStrength(a, this.trump, this.currentTrick[0]?.card.suit));
    return legal[0];
  }
}
