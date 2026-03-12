import { useState, useEffect, useCallback, useRef } from 'react';
import './App.css';

// ─── SCRYFALL IMAGE HOOK ────────────────────────────────────────────────────
const imageCache = {};
function useScryfallImage(cardName) {
  const [url, setUrl] = useState(imageCache[cardName] || null);
  const [loading, setLoading] = useState(!imageCache[cardName]);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!cardName) return;
    if (imageCache[cardName]) { setUrl(imageCache[cardName]); setLoading(false); setError(false); return; }
    setLoading(true); setError(false); setUrl(null);
    fetch(`https://api.scryfall.com/cards/named?exact=${encodeURIComponent(cardName)}`)
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(data => {
        const u = data?.image_uris?.normal || data?.card_faces?.[0]?.image_uris?.normal || null;
        if (u) { imageCache[cardName] = u; setUrl(u); } else setError(true);
        setLoading(false);
      })
      .catch(() => { setError(true); setLoading(false); });
  }, [cardName]);
  return { url, loading, error };
}

// ─── DYNAMIC CARD POOL FROM SCRYFALL ────────────────────────────────────────
function useDynamicCardPool() {
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [totalFetched, setTotalFetched] = useState(0);
  const fetchedRef = useRef(false);

  useEffect(() => {
    if (fetchedRef.current) return;
    fetchedRef.current = true;
    async function fetchCards() {
      const allCards = []; const seen = new Set();
      try {
        let url = `https://api.scryfall.com/cards/search?q=${encodeURIComponent('f:commander sort:edhrec dir:auto')}&order=edhrec&unique=cards`;
        let pages = 0;
        while (url && pages < 14) {
          if (pages > 0) await new Promise(r => setTimeout(r, 80));
          const res = await fetch(url);
          if (!res.ok) break;
          const data = await res.json();
          for (const card of (data.data || [])) {
            if (seen.has(card.name)) continue;
            seen.add(card.name);
            const colors = card.color_identity || [];
            let color = 'colorless';
            if (colors.length > 1) color = 'multi';
            else if (colors.includes('W')) color = 'white';
            else if (colors.includes('U')) color = 'blue';
            else if (colors.includes('B')) color = 'black';
            else if (colors.includes('R')) color = 'red';
            else if (colors.includes('G')) color = 'green';
            const tl = (card.type_line || '').toLowerCase();
            const ol = (card.oracle_text || '').toLowerCase();
            let category = 'creature';
            if (tl.includes('instant') || tl.includes('sorcery')) {
              if (ol.includes('counter target')) category = 'counter';
              else if (ol.includes('destroy') || ol.includes('exile') || ol.includes('damage')) category = 'removal';
              else if (ol.includes('search your library')) category = 'tutor';
              else if (ol.includes('draw')) category = 'draw';
              else category = 'removal';
            } else if (tl.includes('land')) { category = ol.includes('add') ? 'ramp' : 'utility'; }
            else if (tl.includes('artifact') && !tl.includes('creature')) {
              if (ol.includes('add') && (ol.includes('{c}') || ol.includes('mana'))) category = 'ramp';
              else if (ol.includes('draw')) category = 'draw';
              else category = 'combo';
            } else if (tl.includes('enchantment') && !tl.includes('creature')) {
              if (ol.includes("can't") || (ol.includes('cost') && ol.includes('more'))) category = 'stax';
              else if (ol.includes('draw')) category = 'draw';
              else category = 'combo';
            } else {
              if (ol.includes('search your library')) category = 'tutor';
              else if (ol.includes("can't")) category = 'stax';
              else if (ol.includes('draw')) category = 'draw';
              else if (ol.includes('add') && ol.includes('mana')) category = 'ramp';
              else if (ol.includes('return') && ol.includes('graveyard')) category = 'recursion';
              else if (ol.includes('hexproof') || ol.includes('indestructible')) category = 'protection';
            }
            const rank = card.edhrec_rank || 9999;
            let difficulty = rank <= 500 ? 1 : rank <= 2000 ? 2 : 3;
            const oracleText = card.oracle_text || card.card_faces?.[0]?.oracle_text || '';
            if (!oracleText || oracleText.length < 5) continue;
            allCards.push({ name: card.name, color, category, effect: oracleText.length > 250 ? oracleText.substring(0, 247) + '...' : oracleText, difficulty });
          }
          setTotalFetched(allCards.length);
          url = data.has_more ? data.next_page : null;
          pages++;
        }
      } catch (e) { console.log('Scryfall fetch error:', e); }
      setCards(allCards.length > 50 ? allCards : EMBEDDED_CARDS);
      setLoading(false);
    }
    fetchCards();
  }, []);
  return { cards: cards.length ? cards : EMBEDDED_CARDS, loading, totalFetched };
}

// ─── EMBEDDED FALLBACK ──────────────────────────────────────────────────────
const EMBEDDED_CARDS = [
  { name: "Swords to Plowshares", color: "white", category: "removal", effect: "Exile target creature. Its controller gains life equal to its power.", difficulty: 1 },
  { name: "Teferi's Protection", color: "white", category: "protection", effect: "Until your next turn, your life total can't change, you have protection from everything, and all permanents you control gain phasing out.", difficulty: 2 },
  { name: "Smothering Tithe", color: "white", category: "ramp", effect: "Whenever an opponent draws a card, that player may pay {2}. If they don't, you create a Treasure token.", difficulty: 1 },
  { name: "Drannith Magistrate", color: "white", category: "stax", effect: "Your opponents can't cast spells from anywhere other than their hands.", difficulty: 2 },
  { name: "Cyclonic Rift", color: "blue", category: "removal", effect: "Return target nonland permanent you don't control to its owner's hand. Overload {6}{U}.", difficulty: 1 },
  { name: "Counterspell", color: "blue", category: "counter", effect: "Counter target spell.", difficulty: 1 },
  { name: "Rhystic Study", color: "blue", category: "draw", effect: "Whenever an opponent casts a spell, you may draw a card unless that player pays {1}.", difficulty: 1 },
  { name: "Thassa's Oracle", color: "blue", category: "combo", effect: "When Thassa's Oracle enters the battlefield, look at the top X cards where X is devotion to blue. If X >= cards in library, you win.", difficulty: 3 },
  { name: "Notion Thief", color: "blue", category: "combo", effect: "Flash. If an opponent would draw except the first each draw step, they skip that draw and you draw instead.", difficulty: 3 },
  { name: "Force of Will", color: "blue", category: "counter", effect: "You may pay 1 life and exile a blue card from your hand rather than pay this spell's mana cost. Counter target spell.", difficulty: 2 },
  { name: "Demonic Tutor", color: "black", category: "tutor", effect: "Search your library for a card, put that card into your hand, then shuffle.", difficulty: 1 },
  { name: "Toxic Deluge", color: "black", category: "removal", effect: "As an additional cost, pay X life. All creatures get -X/-X until end of turn.", difficulty: 2 },
  { name: "Necropotence", color: "black", category: "draw", effect: "Skip your draw step. Whenever you discard a card, exile it. Pay 1 life: Exile the top card face down. Put it into your hand at next end step.", difficulty: 3 },
  { name: "Opposition Agent", color: "black", category: "stax", effect: "Flash. You control your opponents while they're searching their libraries.", difficulty: 3 },
  { name: "Dockside Extortionist", color: "red", category: "ramp", effect: "ETB: Create X Treasure tokens, where X is the number of artifacts and enchantments your opponents control.", difficulty: 2 },
  { name: "Underworld Breach", color: "red", category: "combo", effect: "Each nonland card in your graveyard has escape. The escape cost is the card's mana cost plus exile three other cards from your graveyard.", difficulty: 3 },
  { name: "Blasphemous Act", color: "red", category: "removal", effect: "Costs {1} less per creature on battlefield. Deals 13 damage to each creature.", difficulty: 1 },
  { name: "Craterhoof Behemoth", color: "green", category: "combo", effect: "Haste. ETB: Creatures you control get +X/+X and trample where X = creatures you control.", difficulty: 1 },
  { name: "Sylvan Library", color: "green", category: "draw", effect: "At draw step, you may draw 2 extra. Choose 2 cards drawn this turn: pay 4 life each or put on top.", difficulty: 3 },
  { name: "Heroic Intervention", color: "green", category: "protection", effect: "Permanents you control gain hexproof and indestructible until end of turn.", difficulty: 1 },
  { name: "Sol Ring", color: "colorless", category: "ramp", effect: "{T}: Add {C}{C}.", difficulty: 1 },
  { name: "Mana Crypt", color: "colorless", category: "ramp", effect: "Upkeep: flip coin, lose = 3 damage. {T}: Add {C}{C}.", difficulty: 1 },
  { name: "Sensei's Divining Top", color: "colorless", category: "draw", effect: "{1}: Look at top 3, reorder. {T}: Draw a card, put Top on top of library.", difficulty: 2 },
  { name: "Isochron Scepter", color: "colorless", category: "combo", effect: "Imprint an instant (MV <= 2). {2}, {T}: Copy it, cast free.", difficulty: 3 },
  { name: "Panharmonicon", color: "colorless", category: "combo", effect: "Artifact/creature ETB triggers you control trigger an additional time.", difficulty: 2 },
  { name: "The One Ring", color: "colorless", category: "draw", effect: "Indestructible. Cast: protection from everything until next turn. Upkeep: lose 1 life per burden counter. {T}: Add burden counter, draw per counter.", difficulty: 2 },
  { name: "Ashnod's Altar", color: "colorless", category: "combo", effect: "Sacrifice a creature: Add {C}{C}.", difficulty: 1 },
  { name: "Korvold, Fae-Cursed King", color: "multi", category: "combo", effect: "Flying. ETB/attack: sacrifice a permanent. Whenever you sacrifice: +1/+1 counter and draw.", difficulty: 2 },
  { name: "The Gitrog Monster", color: "multi", category: "combo", effect: "Deathtouch. Upkeep: sac a land. Extra land drop. Land to graveyard = draw a card.", difficulty: 3 },
  { name: "Assassin's Trophy", color: "multi", category: "removal", effect: "Destroy target permanent an opponent controls. They may search for a basic land.", difficulty: 1 },
];

// ─── AI SCENARIO GENERATOR ─────────────────────────────────────────────────

const DIFFICULTY_PROMPTS = {
  1: `Create a Commander (EDH) rules scenario at INTERMEDIATE difficulty. Focus on: stack ordering, commander tax calculations, combat math with keywords (trample, deathtouch, first strike), trigger ordering, and common card interactions. The player should know basic rules well.`,
  2: `Create a Commander (EDH) rules scenario at ADVANCED difficulty. Focus on: replacement effects, interaction between static abilities, complex trigger stacking across multiple players, state-based actions vs destruction (e.g. -X/-X vs indestructible), ETB interactions with cards like Panharmonicon or Torpor Orb, and how "can't" effects override "can" effects.`,
  3: `Create a Commander (EDH) rules scenario at EXPERT/cEDH difficulty. Focus on: layer system interactions (Humility + Elesh Norn, Blood Moon + Urborg), replacement effect chains, dependency in continuous effects, Doomsday pile sequencing, Ad Nauseam + Angel's Grace, Worldgorger Dragon loops, Gitrog Monster dredge loops, priority edge cases with split second, Containment Priest interactions, timestamp ordering, and other tournament-level rules knowledge.`,
};

const recentTopics = [];
const MAX_RECENT = 20;

async function generateScenario(difficulty) {
  const avoidStr = recentTopics.length > 0
    ? `\n\nIMPORTANT: Do NOT use these cards or topics as the primary focus (they were used recently): ${recentTopics.slice(-15).join(', ')}. Pick different cards and interactions.`
    : '';

  const prompt = `${DIFFICULTY_PROMPTS[difficulty] || DIFFICULTY_PROMPTS[2]}${avoidStr}

Respond ONLY with a valid JSON object (no markdown, no backticks, no preamble). Use this exact structure:
{
  "scenario": "Description of the game state and question",
  "options": ["Option A", "Option B", "Option C", "Option D"],
  "correct": 0,
  "explanation": "Detailed rules explanation of why the correct answer is right",
  "topic": "2-3 word topic label like 'layers humility' or 'stack counterspell'",
  "cards": ["Card Name One", "Card Name Two", "Card Name Three"]
}

Rules:
- The scenario must be specific and unambiguous
- Exactly 4 options, exactly 1 correct (index 0-3)
- The explanation should cite specific Magic rules or principles
- Use real Magic: The Gathering card names
- Make wrong answers plausible — they should represent common misconceptions
- The "cards" array MUST list every Magic card name mentioned anywhere in the scenario, options, and explanation. Use the exact official card name for each.`;

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    const data = await response.json();
    const text = data.content?.map(b => b.text || '').join('') || '';
    const clean = text.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(clean);

    if (parsed.scenario && parsed.options?.length === 4 && typeof parsed.correct === 'number' && parsed.explanation) {
      if (parsed.topic) {
        recentTopics.push(parsed.topic);
        if (recentTopics.length > MAX_RECENT) recentTopics.shift();
      }
      return {
        ...parsed,
        difficulty,
        category: 'ai-generated',
        mentionedCards: Array.isArray(parsed.cards) ? parsed.cards : [],
      };
    }
  } catch (e) {
    console.log('AI scenario generation failed:', e);
  }
  return null;
}

// ─── SCENARIO PREFETCH HOOK ─────────────────────────────────────────────────

function useScenarioPrefetch(difficulty) {
  const bufferRef = useRef([]);  // buffer of pre-generated scenarios
  const fetchingRef = useRef(false);

  const prefetch = useCallback(async (diff) => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    const result = await generateScenario(diff);
    if (result) bufferRef.current.push(result);
    fetchingRef.current = false;
  }, []);

  const getNext = useCallback(() => {
    const scenario = bufferRef.current.shift() || null;
    // Start prefetching the next one immediately
    prefetch(difficulty);
    return scenario;
  }, [difficulty, prefetch]);

  // Kick off initial prefetch
  useEffect(() => {
    if (bufferRef.current.length === 0) prefetch(difficulty);
  }, [difficulty, prefetch]);

  return { getNext, prefetch, bufferSize: bufferRef.current.length };
}

// ─── FALLBACK SCENARIOS ─────────────────────────────────────────────────────

const FALLBACK_SCENARIOS = [
  { difficulty: 1, category: "stack", scenario: "Player A casts Swords to Plowshares on B's creature. B Counterspells. C Counterspells B's Counterspell. What resolves?", options: ["B's counter works", "C's counter stops B's, Swords exiles the creature", "All fizzle", "A chooses"], correct: 1, explanation: "LIFO: C's Counterspell resolves first, countering B's. Then Swords resolves." },
  { difficulty: 1, category: "rules", scenario: "You control Panharmonicon and cast Mulldrifter with evoke. How many cards?", options: ["2", "4", "2 — evoke doesn't trigger ETBs", "6"], correct: 1, explanation: "Evoke still triggers ETBs. Panharmonicon doubles it. Draw 4, then sacrifice." },
  { difficulty: 1, category: "combat", scenario: "5/5 trample attacks, blocked by 2/2 deathtouch. Result?", options: ["Your creature dies, 0 through", "Your creature dies, 3 tramples through", "Both die, 3 through", "Your creature survives"], correct: 2, explanation: "Deathtouch kills your 5/5. You assign 2 lethal to blocker, 3 tramples through. Both creatures die." },
  { difficulty: 1, category: "commander", scenario: "Commander ({2}{G}{G}) cast from command zone 3 times before. Cost?", options: ["{2}{G}{G}", "{4}{G}{G}", "{6}{G}{G}", "{8}{G}{G}"], correct: 3, explanation: "Tax = {2} per previous cast. 3 casts = {6} tax. Total: {8}{G}{G}." },
  { difficulty: 1, category: "rules", scenario: "Opponent casts Cultivate. You have Rhystic Study. They don't pay {1}. What happens?", options: ["Draw + Cultivate countered", "Draw + Cultivate resolves", "Choose draw or counter", "No trigger"], correct: 1, explanation: "Rhystic Study triggers on any spell. You draw if they don't pay. It never counters." },
  { difficulty: 2, category: "stack", scenario: "Smothering Tithe in play. Opponent resolves Wheel of Fortune in a 4-player game. Max Treasures?", options: ["7", "14", "21", "3"], correct: 2, explanation: "3 opponents each draw 7 = 21 Tithe triggers." },
  { difficulty: 2, category: "rules", scenario: "Torpor Orb out. You cast Hullbreaker Horror. Does its cast-trigger still work?", options: ["No — Torpor Orb stops it", "Yes — it triggers on casting spells, not ETB", "Only if it entered before Torpor Orb", "No — stops all creature abilities"], correct: 1, explanation: "Torpor Orb only stops ETB triggers. Hullbreaker triggers on casting spells, which is different." },
  { difficulty: 2, category: "rules", scenario: "You Cyclonic Rift (Overloaded). Before it resolves, opponent casts Teferi's Protection. Their permanents?", options: ["Bounced — Overload already targeted", "Phased out and safe", "Teferi's bounced too", "Protection doesn't stop bounce"], correct: 1, explanation: "Teferi's Protection resolves first. Permanents phase out. Phased-out permanents don't exist on the battlefield." },
  { difficulty: 2, category: "rules", scenario: "Rest in Peace in play. You cast Wheel of Fortune. Where do discards go?", options: ["Graveyard then exiled at cleanup", "Directly to exile", "Only opponent cards exiled", "Only creatures exiled"], correct: 1, explanation: "Rest in Peace replaces graveyard with exile. Discards are exiled directly." },
  { difficulty: 2, category: "combo", scenario: "Ashnod's Altar + Nim Deathmantle + Grave Titan (makes 2 Zombies). Infinite?", options: ["Once per turn only", "Yes: sac all three for {6}, pay {4} Deathmantle, Titan returns with 2 new Zombies", "Need extra mana", "Deathmantle doesn't trigger"], correct: 1, explanation: "Sac Titan + 2 Zombies = {6}. Pay {4} Deathmantle. Titan returns, makes 2 Zombies. Net {2} per loop." },
  { difficulty: 3, category: "rules", scenario: "Humility (all creatures 1/1 no abilities) then Elesh Norn enters. Creatures' P/T?", options: ["All 1/1 no abilities", "Your 3/3 no abilities, opponents' -1/-1 (die)", "All 3/3 no abilities", "Depends on timestamp — Norn last, so her +2/+2 and -2/-2 apply after Humility"], correct: 3, explanation: "Same layer = timestamp order. Humility first (1/1), then Elesh Norn (+2/+2 yours, -2/-2 opponents). Your creatures: 3/3. Opponents': -1/-1 (die). All lose abilities from Humility." },
  { difficulty: 3, category: "combo", scenario: "Helm of Obedience X=1 targeting opponent with Rest in Peace. Result?", options: ["One card exiled", "Entire library exiled", "Helm fizzles", "One card then stops"], correct: 1, explanation: "Helm stops when creature hits graveyard. RIP replaces graveyard with exile. Condition never met. Entire library exiled." },
  { difficulty: 3, category: "rules", scenario: "Blood Moon in play. Opponent plays Urborg, Tomb of Yawgmoth. What happens?", options: ["All lands are Mountains and Swamps", "Urborg is just a Mountain — lost its ability", "Urborg overrides Blood Moon", "Urborg makes Mountains also Swamps"], correct: 1, explanation: "Blood Moon removes all abilities and types from nonbasics, making them Mountains. Urborg is nonbasic, so it's just a Mountain with no abilities." },
  { difficulty: 3, category: "rules", scenario: "Teferi, Mage of Zhalfir (opponents cast at sorcery speed only) vs opponent's Vedalken Orrery (cast as though flash). Can opponent cast at instant speed?", options: ["Yes — Orrery grants flash", "No — restrictions beat permissions", "Only instants", "They cancel out"], correct: 1, explanation: "Magic rule: restrictions override permissions. Teferi restricts to sorcery speed. Orrery permits flash. Restriction wins." },
  { difficulty: 3, category: "combo", scenario: "Ad Nauseam with Angel's Grace on the stack. Can you exile your entire library to hand?", options: ["No — stops at 0 life", "Yes — Angel's Grace prevents going below 1, Ad Nauseam is 'may' so keep going", "You exile everything but die next upkeep", "They don't interact"], correct: 1, explanation: "Angel's Grace: can't lose, life can't go below 1. Ad Nauseam: 'you may repeat.' Exile entire library to hand. Classic cEDH win setup." },
  { difficulty: 3, category: "rules", scenario: "Necropotence in play. You cast Brainstorm (draw 3, put 2 back on library). Does Necropotence exile anything?", options: ["The 2 put back are exiled", "Nothing — putting on library isn't discarding", "All 3 drawn are exiled", "Next 2 draws are exiled"], correct: 1, explanation: "Necropotence exiles cards you discard. Brainstorm puts cards on top of library, which is not discarding. Nothing exiled." },
  { difficulty: 3, category: "rules", scenario: "Containment Priest in play. Opponent activates Birthing Pod. What happens to the searched creature?", options: ["Enters normally", "Exiled — it wasn't cast", "Enters then immediately exiled", "Only affects your creatures"], correct: 1, explanation: "Containment Priest: nontoken creatures not cast are exiled instead of entering. Pod puts without casting. Creature exiled." },
];

// ─── HELPERS ────────────────────────────────────────────────────────────────

const CATEGORIES = [
  { id: 'all', label: 'All', icon: '✦' }, { id: 'removal', label: 'Removal', icon: '⚔️' },
  { id: 'ramp', label: 'Ramp', icon: '💎' }, { id: 'draw', label: 'Draw', icon: '📜' },
  { id: 'counter', label: 'Counters', icon: '🛡' }, { id: 'combo', label: 'Combos', icon: '⚡' },
  { id: 'tutor', label: 'Tutors', icon: '🔍' }, { id: 'stax', label: 'Stax', icon: '🔒' },
  { id: 'protection', label: 'Protection', icon: '🛡️' }, { id: 'recursion', label: 'Recursion', icon: '♻️' },
  { id: 'creature', label: 'Creatures', icon: '👹' },
];

const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const maskCardName = (t, n) => { if (!t || !n) return t; return t.replace(new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '[CARD NAME]'); };

// ─── ANTI-REPETITION ────────────────────────────────────────────────────────
class RecentTracker {
  constructor(maxSize = 25) { this.recent = []; this.max = maxSize; }
  add(id) { this.recent.push(id); if (this.recent.length > this.max) this.recent.shift(); }
  has(id) { return this.recent.includes(id); }
  filter(items, getId) {
    const available = items.filter(i => !this.has(getId(i)));
    return available.length > 0 ? available : items; // fallback to all if everything is "recent"
  }
}

// ─── COMPONENTS ─────────────────────────────────────────────────────────────

function ScryfallCard({ cardName, hideText = false, width = 220 }) {
  const { url, loading, error } = useScryfallImage(cardName);
  const [imgLoaded, setImgLoaded] = useState(false);
  useEffect(() => { setImgLoaded(false); }, [cardName]);
  return (
    <div style={{ position: 'relative', width, display: 'inline-block' }}>
      {(loading || (!imgLoaded && !error)) && <div className="card-placeholder" style={{ width, height: width * 1.4 }}><span className="pulse">Loading card...</span></div>}
      {error && <div className="card-placeholder" style={{ width, height: width * 1.4 }}><span className="card-name-fallback">{cardName}</span><span style={{ fontSize: 11, color: '#6A5838' }}>Image unavailable</span></div>}
      {url && <img src={url} alt={cardName} onLoad={() => setImgLoaded(true)} style={{ width, borderRadius: 12, display: imgLoaded ? 'block' : 'none', boxShadow: '0 4px 24px rgba(0,0,0,0.5)' }} />}
      {imgLoaded && hideText && <div className="text-overlay"><span className="question-mark">?</span></div>}
    </div>
  );
}

function CardPopup({ cardName, onClose }) {
  if (!cardName) return null;
  return (
    <div className="popup-overlay" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} style={{ textAlign: 'center' }}>
        <ScryfallCard cardName={cardName} width={300} />
        <div style={{ marginTop: 12, color: '#7A6848', fontSize: 12, fontFamily: "'Cinzel', serif" }}>Tap anywhere to close</div>
      </div>
    </div>
  );
}

function CardLinkedText({ text, onCardClick, cardNames, style = {} }) {
  if (!cardNames?.length) return <span style={style}>{text}</span>;
  const sorted = [...cardNames].sort((a, b) => b.length - a.length);
  const re = new RegExp(`(${sorted.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g');
  return (
    <span style={style}>
      {text.split(re).map((p, i) =>
        sorted.includes(p) ? <span key={i} className="card-link" onClick={e => { e.stopPropagation(); onCardClick(p); }}>{p}</span> : <span key={i}>{p}</span>
      )}
    </span>
  );
}

// ─── MAIN APP ───────────────────────────────────────────────────────────────

export default function App() {
  const { cards: cardPool, loading: poolLoading, totalFetched } = useDynamicCardPool();
  const [screen, setScreen] = useState('home');
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [totalAnswered, setTotalAnswered] = useState(0);
  const [totalCorrect, setTotalCorrect] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [difficulty, setDifficulty] = useState(1);
  const [popupCard, setPopupCard] = useState(null);

  // Flashcard state
  const [currentCard, setCurrentCard] = useState(null);
  const [options, setOptions] = useState([]);
  const [revealed, setRevealed] = useState(false);
  const [correct, setCorrect] = useState(null);
  const [selectedIdx, setSelectedIdx] = useState(null);

  // Scenario state
  const [currentScenario, setCurrentScenario] = useState(null);
  const [scenarioRevealed, setScenarioRevealed] = useState(false);
  const [scenarioSelected, setScenarioSelected] = useState(null);
  const [scenarioLoading, setScenarioLoading] = useState(false);

  const [fadeIn, setFadeIn] = useState(true);

  // Trackers
  const cardTrackerRef = useRef(new RecentTracker(30));
  const scenarioTrackerRef = useRef(new RecentTracker(15));

  // Prefetch
  const { getNext: getNextAI, prefetch } = useScenarioPrefetch(difficulty);

  const cardNames = cardPool.map(c => c.name);
  const transition = useCallback(fn => { setFadeIn(false); setTimeout(() => { fn(); setFadeIn(true); }, 200); }, []);

  const filtered = useCallback(() => {
    let c = cardPool.filter(c => c.difficulty <= difficulty);
    if (selectedCategory !== 'all') c = c.filter(x => x.category === selectedCategory);
    return c.length ? c : cardPool.filter(c => c.difficulty <= difficulty);
  }, [difficulty, selectedCategory, cardPool]);

  const nextCard = useCallback(() => {
    const cards = filtered();
    if (!cards.length) return;
    const tracker = cardTrackerRef.current;
    const available = tracker.filter(cards, c => c.name);
    const card = available[Math.floor(Math.random() * available.length)];
    tracker.add(card.name);
    const wrongs = shuffle(cardPool.filter(c => c.effect !== card.effect).map(c => c.effect)).slice(0, 3);
    setCurrentCard(card); setOptions(shuffle([card.effect, ...wrongs]));
    setRevealed(false); setCorrect(null); setSelectedIdx(null);
  }, [filtered, cardPool]);

  const nextScenario = useCallback(async () => {
    // Try AI-generated first
    const aiScenario = getNextAI();
    if (aiScenario) {
      setCurrentScenario(aiScenario);
      setScenarioRevealed(false); setScenarioSelected(null);
      setScenarioLoading(false);
      return;
    }

    // Show loading while we wait for AI
    setScenarioLoading(true);
    setScenarioRevealed(false); setScenarioSelected(null);

    // Try to generate one now
    const generated = await generateScenario(difficulty);
    if (generated) {
      setCurrentScenario(generated);
      setScenarioLoading(false);
      // Prefetch next
      prefetch(difficulty);
      return;
    }

    // Fallback to pre-written
    const tracker = scenarioTrackerRef.current;
    const pool = FALLBACK_SCENARIOS.filter(s => s.difficulty <= difficulty);
    const available = tracker.filter(pool, s => s.scenario.substring(0, 50));
    const s = available[Math.floor(Math.random() * available.length)];
    tracker.add(s.scenario.substring(0, 50));
    setCurrentScenario(s);
    setScenarioLoading(false);
    // Keep trying to prefetch AI scenarios
    prefetch(difficulty);
  }, [difficulty, getNextAI, prefetch]);

  const answer = (opt, idx) => {
    if (revealed) return;
    const ok = opt === currentCard.effect;
    setRevealed(true); setCorrect(ok); setSelectedIdx(idx); setTotalAnswered(p => p + 1);
    if (ok) { setScore(p => p + 10 * difficulty); setStreak(p => { const n = p + 1; setBestStreak(b => Math.max(b, n)); return n; }); setTotalCorrect(p => p + 1); }
    else setStreak(0);
    // Prefetch next scenario in background
    prefetch(difficulty);
  };

  const answerScenario = idx => {
    if (scenarioRevealed) return;
    setScenarioSelected(idx); setScenarioRevealed(true); setTotalAnswered(p => p + 1);
    if (idx === currentScenario.correct) { setScore(p => p + 15 * currentScenario.difficulty); setStreak(p => { const n = p + 1; setBestStreak(b => Math.max(b, n)); return n; }); setTotalCorrect(p => p + 1); }
    else setStreak(0);
    // Prefetch next
    prefetch(difficulty);
  };

  const acc = totalAnswered > 0 ? Math.round(totalCorrect / totalAnswered * 100) : 0;

  return (
    <div className="app">
      <div className="ornament-tl" /><div className="ornament-br" />
      {popupCard && <CardPopup cardName={popupCard} onClose={() => setPopupCard(null)} />}

      <div className="container" style={{ opacity: fadeIn ? 1 : 0 }}>
        {/* HOME */}
        {screen === 'home' && (
          <div className="fade-in">
            <div className="header">
              <div className="logo">⚔️</div>
              <h1 className="title">COMMANDER<br />TRAINER</h1>
              <p className="subtitle">Master the format. Know every card.</p>
              <p className="subtitle" style={{ marginTop: 2 }}>
                {poolLoading ? <span>{totalFetched > 0 ? `Loading... ${totalFetched} cards` : 'Connecting to Scryfall...'}</span>
                  : <span>{cardPool.length.toLocaleString()} cards · AI-generated scenarios</span>}
              </p>
              {poolLoading && <div className="loading-bar"><div className="loading-bar-inner" /></div>}
              <div className="header-divider" />
            </div>

            <div className="stats-grid">
              {[{ l: 'Score', v: score, i: '✦' }, { l: 'Streak', v: streak, i: '🔥' }, { l: 'Best', v: bestStreak, i: '⭐' }, { l: 'Acc', v: `${acc}%`, i: '🎯' }].map(s => (
                <div key={s.l} className="stat"><div className="stat-icon">{s.i}</div><div className="stat-value">{s.v}</div><div className="stat-label">{s.l}</div></div>
              ))}
            </div>

            <button className="mode-btn mode-blue" onClick={() => transition(() => { setScreen('flashcards'); nextCard(); })}>
              <span className="mode-icon">📖</span>
              <div><div className="mode-title" style={{ color: '#90B868' }}>Card Knowledge</div><div className="mode-desc">See the card, guess its oracle text</div></div>
            </button>
            <button className="mode-btn mode-red" onClick={() => transition(() => { setScreen('scenarios'); nextScenario(); })}>
              <span className="mode-icon">⚡</span>
              <div><div className="mode-title" style={{ color: '#D88860' }}>Rules Scenarios</div><div className="mode-desc">AI-generated interaction puzzles</div></div>
            </button>

            <div className="settings-box">
              <div className="settings-title">SETTINGS</div>
              <div className="setting-label">Difficulty</div>
              <div className="diff-row">
                {[1, 2, 3].map(d => (
                  <button key={d} className={`diff-btn ${d === difficulty ? 'active' : ''}`} onClick={() => setDifficulty(d)}>
                    {['Apprentice', 'Adept', 'Archmage'][d - 1]}
                  </button>
                ))}
              </div>
              <div className="setting-label" style={{ marginTop: 12 }}>Category</div>
              <div className="cat-row">
                {CATEGORIES.map(c => (
                  <button key={c.id} className={`cat-btn ${selectedCategory === c.id ? 'active' : ''}`} onClick={() => setSelectedCategory(c.id)}>{c.icon} {c.label}</button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* FLASHCARDS */}
        {screen === 'flashcards' && currentCard && (
          <div className="fade-in">
            <div className="top-bar">
              <button className="back-btn" onClick={() => transition(() => setScreen('home'))}>← Back</button>
              <div className="score-bar">
                <span style={{ color: '#C8982C' }}>✦ {score}</span>
                <span style={{ color: streak > 0 ? '#D88860' : '#6A5838' }}>🔥 {streak}</span>
              </div>
            </div>
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
              <ScryfallCard cardName={currentCard.name} hideText={!revealed} width={240} />
            </div>
            <div className="prompt-text">What does this card do?</div>
            <div className="options-col">
              {options.map((opt, i) => {
                const isOk = opt === currentCard.effect; const picked = i === selectedIdx;
                let cls = 'option-btn';
                if (revealed && isOk) cls += ' correct';
                else if (revealed && picked) cls += ' incorrect';
                return (
                  <button key={i} className={cls} onClick={() => answer(opt, i)} style={{ cursor: revealed ? 'default' : 'pointer' }}>
                    {revealed && isOk && '✓ '}{revealed && picked && !isOk && '✗ '}{maskCardName(opt, currentCard.name)}
                  </button>
                );
              })}
            </div>
            {revealed && (
              <div className="result-area fade-in">
                <div className={`result-text ${correct ? 'text-green' : 'text-red'}`}>{correct ? `Correct! +${10 * difficulty}` : 'Incorrect'}</div>
                <button className="next-btn" onClick={() => transition(nextCard)}>Next Card →</button>
              </div>
            )}
          </div>
        )}

        {/* SCENARIOS */}
        {screen === 'scenarios' && (
          <div className="fade-in">
            <div className="top-bar">
              <button className="back-btn" onClick={() => transition(() => setScreen('home'))}>← Back</button>
              <div className="score-bar">
                <span style={{ color: '#C8982C' }}>✦ {score}</span>
                <span style={{ color: streak > 0 ? '#D88860' : '#6A5838' }}>🔥 {streak}</span>
              </div>
            </div>

            {scenarioLoading && (
              <div style={{ textAlign: 'center', padding: '60px 20px' }}>
                <div style={{ fontSize: 28, marginBottom: 12, filter: 'drop-shadow(0 0 12px rgba(160,100,20,0.3))' }}>⚡</div>
                <div style={{ fontFamily: "'Cinzel', serif", fontSize: 14, color: '#C8982C', marginBottom: 8 }}>Conjuring a new scenario...</div>
                <div className="loading-bar" style={{ maxWidth: 200, margin: '0 auto' }}><div className="loading-bar-inner" /></div>
              </div>
            )}

            {!scenarioLoading && currentScenario && (() => {
              // Merge card names from pool + any mentioned in the AI-generated scenario
              const mentioned = currentScenario.mentionedCards || [];
              const allLinkableNames = [...new Set([...cardNames, ...mentioned])];
              return (
              <>
                <div className="badge-row">
                  <span className={`badge badge-diff-${currentScenario.difficulty}`}>{['Apprentice', 'Adept', 'Archmage'][currentScenario.difficulty - 1]}</span>
                  <span className="badge badge-cat">{currentScenario.category}</span>
                </div>
                <div className="hint-text">💡 Tap <span className="card-link-example">gold names</span> to view card</div>
                <div className="scenario-box">
                  <CardLinkedText text={currentScenario.scenario} onCardClick={setPopupCard} cardNames={allLinkableNames} style={{ fontSize: 15, color: '#D8D0B8', lineHeight: 1.6 }} />
                </div>
                <div className="options-col">
                  {currentScenario.options.map((opt, i) => {
                    let cls = 'option-btn';
                    if (scenarioRevealed && i === currentScenario.correct) cls += ' correct';
                    else if (scenarioRevealed && i === scenarioSelected && i !== currentScenario.correct) cls += ' incorrect';
                    return (
                      <button key={i} className={cls} onClick={() => answerScenario(i)} style={{ cursor: scenarioRevealed ? 'default' : 'pointer' }}>
                        {scenarioRevealed && i === currentScenario.correct && '✓ '}
                        {scenarioRevealed && i === scenarioSelected && i !== currentScenario.correct && '✗ '}
                        <CardLinkedText text={opt} onCardClick={setPopupCard} cardNames={allLinkableNames} />
                      </button>
                    );
                  })}
                </div>
                {scenarioRevealed && (
                  <div className="result-area fade-in">
                    <div className="explanation-box">
                      <div className="explanation-title">EXPLANATION</div>
                      <CardLinkedText text={currentScenario.explanation} onCardClick={setPopupCard} cardNames={allLinkableNames} style={{ fontSize: 13, color: '#B8B098', lineHeight: 1.6 }} />
                    </div>
                    <div className={`result-text ${scenarioSelected === currentScenario.correct ? 'text-green' : 'text-red'}`}>
                      {scenarioSelected === currentScenario.correct ? `Correct! +${15 * currentScenario.difficulty}` : 'Incorrect'}
                    </div>
                    <button className="next-btn" onClick={() => transition(nextScenario)}>Next Scenario →</button>
                  </div>
                )}
              </>
              );
            })()}
          </div>
        )}

        <div className="footer">Commander Trainer · Scryfall + Claude AI</div>
      </div>
    </div>
  );
}
