(() => {
  "use strict";

  const DURABILITY_TARGETS = [2, 3, 5, 7, 9, 11, 13, 15];
  const EPSILON = 1e-12;
  const PAIR_KEY_BASE = 1000000;
  const MAX_BATTLE_CACHE_ENTRIES = 600;
  const STORAGE_KEY = "recursive-combat-model-v10";
  const OLD_STORAGE_KEYS = ["recursive-combat-model-v9", "recursive-combat-model-v8", "recursive-combat-model-v7", "recursive-combat-model-v6", "recursive-combat-model-v5", "recursive-combat-model-v4", "recursive-combat-model-v3", "recursive-combat-model-v2"];

  const defaultSettings = {
    pistolHitOn: 4,
    pistolCritOn: 6,
    pistolAttacks: 1,
    pistolOpportunity: 1,
    pistolActionCost: 1,
    targetWinRate: 0.5,
    pointsPerPistol: 10,
    maxPistolCount: 150,
    maxDuelCount: 60,
    maxBalanceCount: 200,
    stopSearchAtWinRate: 0.99,
    maxTurns: 45,
  };

  const presetUnits = [
    unit("pistol", "Pistol", "Normal", "Ranged", "Baseline unit.", 1, 1, 1, 4, 6, "Normal", 1, 1, true, 0, 0, 0, 0, true),
    unit("unarmed", "Unarmed", "Normal", "Basic", "Normal melee-gated unit preset: 1 attack, 50% attack opportunity, hits on 5+, crits on 6+, natural 6 cascades.", 1, 0.5, 1, 5, 6, "Normal", 1, 1, true, 0, 0, 0, 0, true),
    unit("sword", "Sword", "Normal", "Melee", "Melee attack opportunity defaults to 50%. Hits on 2+.", 1, 0.5, 1, 2, 6, "Normal", 1, 1, true, 0, 0, 0, 0, true),
    { ...unit("mace", "Mace", "Normal", "Melee", "Melee attack opportunity defaults to 50%. Hits on 2+ and ignores armor.", 1, 0.5, 1, 2, 6, "Normal", 1, 1, true, 0, 0, 0, 0, true), ignoreArmor: true },
    { ...unit("spear", "Spear", "Normal", "Melee", "Melee attack opportunity defaults to 50%. Hits on 3+ and ignores armor.", 1, 0.5, 1, 3, 6, "Normal", 1, 1, true, 0, 0, 0, 0, true), ignoreArmor: true },
    unit("rifle", "Rifle", "Normal", "Ranged", "Better hit chance than pistol.", 1, 1, 1, 3, 6, "Normal", 1, 1, true, 0, 0, 0, 0, true),
    { ...unit("sniper", "Sniper", "Normal", "Ranged", "Hits on 3+, crits on 5+, ignores armor, helmet, and cover, only natural 6 cascades, fires every other turn.", 1, 1, 2, 3, 5, "Normal", 1, 1, true, 0, 0, 0, 0, true), ignoreArmor: true, ignoreHelmet: true, ignoreCover: true },

    // Special unit ladder from the provided table.
    // Beast units use the Beast Attack table row: Roll/3 = crits, 100% opportunity.
    // Hero keeps the standard 4+/6+ attack profile because the table only specifies attacks and durability.
    unit("hero", "Hero", "Special", "Durable", "Table preset: 2 attacks / turn, durability 2. Standard 4+/6+ attack assumed.", 2, 1, 1, 4, 6, "Normal", 1, 2, false, 0, 0, 0, 0, true),
    unit("minor-beast", "Minor Beast", "Beast", "Durable", "Table preset: 2 attacks / turn, durability 3. Beast Attack: Roll/3 = crits.", 2, 1, 1, 4, 6, "Roll/3 Crits", 3, 3, false, 0, 0, 0, 0, true),
    unit("feral-beast", "Feral Beast", "Beast", "Durable", "Table preset: 3 attacks / turn, durability 5. Beast Attack: Roll/3 = crits.", 3, 1, 1, 4, 6, "Roll/3 Crits", 3, 5, false, 0, 0, 0, 0, true),
    unit("brutal-beast", "Brutal Beast", "Beast", "Durable", "Table preset: 4 attacks / turn, durability 7. Beast Attack: Roll/3 = crits.", 4, 1, 1, 4, 6, "Roll/3 Crits", 3, 7, false, 0, 0, 0, 0, true),
    unit("elder-beast", "Elder Beast", "Beast", "Durable", "Table preset: 5 attacks / turn, durability 9. Beast Attack: Roll/3 = crits.", 5, 1, 1, 4, 6, "Roll/3 Crits", 3, 9, false, 0, 0, 0, 0, true),
    unit("ancient-beast", "Ancient Beast", "Beast", "Durable", "Table preset: 6 attacks / turn, durability 11. Beast Attack: Roll/3 = crits.", 6, 1, 1, 4, 6, "Roll/3 Crits", 3, 11, false, 0, 0, 0, 0, true),
    unit("mythic-beast", "Mythic Beast", "Beast", "Durable", "Table preset: 7 attacks / turn, durability 13. Beast Attack: Roll/3 = crits.", 7, 1, 1, 4, 6, "Roll/3 Crits", 3, 13, false, 0, 0, 0, 0, true),
    unit("apex-beast", "Apex Beast", "Beast", "Durable", "Table preset: 8 attacks / turn, durability 15. Beast Attack: Roll/3 = crits.", 8, 1, 1, 4, 6, "Roll/3 Crits", 3, 15, false, 0, 0, 0, 0, true),

    unit("artillery", "NonProjectile Artillery", "Artillery", "Anti-Durable", "Roll/3 crits, takes a turn to load, durability 2.", 1, 1, 2, 4, 6, "Roll/3 Crits", 3, 2, false, 0, 0, 0, 0, true),
    unit("beast-attack", "Beast Attack", "Beast", "Attack Profile", "Weapon table preset: Roll/3 = crits.", 1, 1, 1, 4, 6, "Roll/3 Crits", 3, 1, true, 0, 0, 0, 0, true),
    unit("multi-hit", "MultiCRIT/HIT Weapon", "Normal", "Anti-Normal", "Discrete FLOOR(roll / 2) hits; natural 6 also contributes one crit and cascades.", 1, 1, 1, 4, 6, "Roll/2 Hits", 2, 1, true, 0, 0, 0, 0, true),
  ];

  function unit(id, name, unitType, role, notes, attacks, opportunity, actionCost, hitOn, critOn, outputType, outputDivisor, durability, diesAny, armor, helmet, shield, cover, lockedPreset) {
    return {
      id, name, unitType, role, notes,
      attacks, opportunity, actionCost, hitOn, critOn,
      cascadeOn6: true,
      outputType, outputDivisor,
      durability, diesAny,
      armor, helmet, shield, cover,
      ignoreArmor: false,
      ignoreHelmet: false,
      ignoreShield: false,
      ignoreCover: false,
      situationalFrequency: 0.5,
      situationalAdjustment: 0,
      lockedPreset: !!lockedPreset,
    };
  }

  const blankUnit = unit("custom-template", "Custom Unit", "Normal", "Custom", "Custom rules.", 1, 1, 1, 4, 6, "Normal", 1, 1, true, 0, 0, 0, 0, false);

  let state = loadState();

  const $ = (id) => document.getElementById(id);
  const chartHoverState = new WeakMap();
  const battleResultCache = new Map();


  function loadState() {
    const keys = [STORAGE_KEY, ...OLD_STORAGE_KEYS];
    for (const storageKey of keys) {
      try {
        const raw = localStorage.getItem(storageKey);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed.units)) throw new Error("Bad unit list");
        const settings = { ...defaultSettings, ...(parsed.settings || {}) };
        if (!Number.isFinite(Number(settings.maxBalanceCount))) settings.maxBalanceCount = defaultSettings.maxBalanceCount;
        if (!Number.isFinite(Number(settings.stopSearchAtWinRate))) settings.stopSearchAtWinRate = defaultSettings.stopSearchAtWinRate;
        if (storageKey !== STORAGE_KEY && Number(settings.maxDuelCount) <= 40) settings.maxDuelCount = defaultSettings.maxDuelCount;
        if (storageKey !== STORAGE_KEY && Number(settings.maxPistolCount) <= 40) settings.maxPistolCount = defaultSettings.maxPistolCount;
        if (storageKey !== STORAGE_KEY && Number(settings.maxBalanceCount) <= 40) settings.maxBalanceCount = defaultSettings.maxBalanceCount;
        const units = mergePresetUnits(parsed.units);
        return {
          units,
          settings,
          selectedUnitId: unitIdExists(parsed.selectedUnitId, units) ? parsed.selectedUnitId : "pistol",
          duelAId: unitIdExists(parsed.duelAId, units) ? parsed.duelAId : "pistol",
          duelBId: unitIdExists(parsed.duelBId, units) ? parsed.duelBId : "minor-beast",
          duelACount: parsed.duelACount ?? 1,
          duelBCount: parsed.duelBCount ?? 1,
          balanceValueId: unitIdExists(parsed.balanceValueId, units) ? parsed.balanceValueId : (unitIdExists(parsed.duelAId, units) ? parsed.duelAId : "pistol"),
          balanceTargetId: unitIdExists(parsed.balanceTargetId, units) ? parsed.balanceTargetId : (unitIdExists(parsed.duelBId, units) ? parsed.duelBId : "minor-beast"),
          balanceTargetCount: parsed.balanceTargetCount ?? 1,
        };
      } catch {
        // Try the next storage key before falling back to defaults.
      }
    }
    return {
      units: presetUnits.map(clone),
      settings: { ...defaultSettings },
      selectedUnitId: "pistol",
      duelAId: "pistol",
      duelBId: "minor-beast",
      duelACount: 1,
      duelBCount: 12,
      balanceValueId: "pistol",
      balanceTargetId: "minor-beast",
      balanceTargetCount: 12,
    };
  }

  function unitIdExists(id, units = presetUnits) {
    return units.some((u) => u.id === id);
  }

  function mergePresetUnits(savedUnits) {
    // Keep only true user-created custom units from saved storage.
    // This lets updated preset lists add new defaults and remove retired locked presets
    // such as the old generic Beast without keeping stale duplicates.
    const savedCustom = savedUnits.filter((u) => !u.lockedPreset && !presetUnits.some((p) => p.id === u.id));
    return [...presetUnits.map(clone), ...savedCustom.map(clone)];
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function getSelectedUnit() {
    return state.units.find((u) => u.id === state.selectedUnitId) || state.units[0];
  }

  function getUnit(id) {
    return state.units.find((u) => u.id === id) || state.units[0];
  }

  function updateUnit(id, patch) {
    state.units = state.units.map((u) => u.id === id ? { ...u, ...patch } : u);
    saveState();
    renderAll();
    scheduleAllRuns();
  }

  function clamp(n, min, max) {
    const v = Number(n);
    return Math.max(min, Math.min(max, Number.isFinite(v) ? v : min));
  }

  function clamp01(n) { return clamp(n, 0, 1); }
  function intish(n, fallback = 0) {
    const v = Number(n);
    if (!Number.isFinite(v)) return fallback;
    return Math.max(0, Math.floor(v));
  }
  function pct(n) { return Number.isFinite(n) ? `${(n * 100).toFixed(2)}%` : "—"; }
  function num(n, digits = 3) { return Number.isFinite(n) ? Number(n).toFixed(digits) : "—"; }
  function key(h, c) { return h * PAIR_KEY_BASE + c; }
  function parseKey(k) {
    if (typeof k === "number") return [Math.floor(k / PAIR_KEY_BASE), k % PAIR_KEY_BASE];
    return String(k).split(",").map(Number);
  }
  function addToMap(map, k, p) { if (p > 0) map.set(k, (map.get(k) || 0) + p); }
  function zeroDist() { return new Map([[key(0, 0), 1]]); }
  function defenseModifierForAttack(attacker, defender) {
    const inCover = intish(defender.cover) > 0;
    let modifier = 0;
    if (!attacker.ignoreCover) modifier += intish(defender.cover);
    if (!inCover && !attacker.ignoreArmor) modifier += intish(defender.armor);
    if (!attacker.ignoreHelmet) modifier += intish(defender.helmet);
    if (!inCover && !attacker.ignoreShield) modifier += intish(defender.shield);
    return modifier;
  }
  function opportunity(u) { return clamp01(Number(u.opportunity)); }

  function rollOutcome(roll, attacker, targetDefense = 0) {
    const outputType = attacker.outputType || "Normal";
    const divisor = Math.max(1, Number(attacker.outputDivisor) || 1);
    const hitOn = Number(attacker.hitOn) + Number(targetDefense || 0);
    const critOn = Number(attacker.critOn);
    const naturalSix = roll === 6;
    const cascades = !!attacker.cascadeOn6 && naturalSix;

    if (outputType === "Roll/2 Hits") {
      return { hits: Math.floor(roll / divisor), crits: naturalSix ? 1 : 0, cascades };
    }
    if (outputType === "Roll/3 Crits") {
      return { hits: 0, crits: Math.floor(roll / divisor), cascades };
    }
    if (outputType === "Fixed Hits") {
      const crit = roll >= critOn || naturalSix;
      const hit = roll >= hitOn || crit;
      return { hits: hit ? divisor : 0, crits: crit ? 1 : 0, cascades };
    }
    if (outputType === "Fixed Crits") {
      const crit = roll >= critOn || naturalSix;
      const hit = roll >= hitOn && !crit;
      return { hits: hit ? 1 : 0, crits: crit ? divisor : 0, cascades };
    }

    const crit = roll >= critOn || naturalSix;
    const hit = roll >= hitOn && !crit;
    return { hits: hit ? 1 : 0, crits: crit ? 1 : 0, cascades };
  }

  function packageDistribution(attacker, targetDefense, caps) {
    const capH = Math.max(0, intish(caps.hits));
    const capC = Math.max(0, intish(caps.crits));
    const finalDist = new Map();
    let pending = new Map([["0,0", 1]]);

    for (let depth = 0; depth < 220; depth++) {
      const nextPending = new Map();
      let pendingMass = 0;
      for (const [stateKey, stateProb] of pending.entries()) {
        const [h0, c0] = parseKey(stateKey);
        for (let roll = 1; roll <= 6; roll++) {
          const out = rollOutcome(roll, attacker, targetDefense);
          const h = Math.min(capH, h0 + out.hits);
          const c = Math.min(capC, c0 + out.crits);
          const p = stateProb / 6;
          const k = key(h, c);
          if (out.cascades && !(h === capH && c === capC)) {
            addToMap(nextPending, k, p);
            pendingMass += p;
          } else {
            addToMap(finalDist, k, p);
          }
        }
      }
      pending = nextPending;
      if (pendingMass < EPSILON) break;
    }

    for (const [stateKey, p] of pending.entries()) addToMap(finalDist, stateKey, p);
    return finalDist;
  }

  function convolve(a, b, caps) {
    const capH = Math.max(0, intish(caps.hits));
    const capC = Math.max(0, intish(caps.crits));
    const out = new Map();
    for (const [ka, pa] of a.entries()) {
      const [ha, ca] = parseKey(ka);
      for (const [kb, pb] of b.entries()) {
        const [hb, cb] = parseKey(kb);
        addToMap(out, key(Math.min(capH, ha + hb), Math.min(capC, ca + cb)), pa * pb);
      }
    }
    return out;
  }

  function convolvePower(baseDist, count, caps) {
    let n = intish(count);
    let result = zeroDist();
    let base = baseDist;
    while (n > 0) {
      if (n % 2 === 1) result = convolve(result, base, caps);
      n = Math.floor(n / 2);
      if (n > 0) base = convolve(base, base, caps);
    }
    return result;
  }

  function multiPackageDistribution(attacker, packages, targetDefense, caps, cache) {
    const count = intish(packages);
    if (count <= 0) return zeroDist();
    const baseSig = JSON.stringify({
      id: attacker.id,
      name: attacker.name,
      hitOn: attacker.hitOn,
      critOn: attacker.critOn,
      cascadeOn6: attacker.cascadeOn6,
      outputType: attacker.outputType,
      outputDivisor: attacker.outputDivisor,
      targetDefense,
      caps,
    });
    const sig = `${count}:${baseSig}`;
    if (cache && cache.has(sig)) return cache.get(sig);
    const oneSig = `one:${baseSig}`;
    const one = cache && cache.has(oneSig) ? cache.get(oneSig) : packageDistribution(attacker, targetDefense, caps);
    if (cache && !cache.has(oneSig)) cache.set(oneSig, one);
    const dist = convolvePower(one, count, caps);
    if (cache) cache.set(sig, dist);
    return dist;
  }

  function readyTurnDistribution(attacker, packages, targetDefense, caps) {
    const cache = new Map();
    const attackDist = multiPackageDistribution(attacker, packages, targetDefense, caps, cache);
    const opp = opportunity(attacker);
    if (opp >= 1) return attackDist;
    const out = new Map();
    addToMap(out, "0,0", 1 - opp);
    for (const [k, p] of attackDist.entries()) addToMap(out, k, p * opp);
    return out;
  }

  function distributionStats(dist) {
    let hits = 0, crits = 0, mass = 0;
    for (const [k, p] of dist.entries()) {
      const [h, c] = parseKey(k);
      hits += h * p;
      crits += c * p;
      mass += p;
    }
    return { hits, crits, kills: hits + crits, mass };
  }

  function sideOptions(attacker, packages, targetDefense, caps, cooldown, cache) {
    const cd = intish(cooldown);
    if (cd > 0) return [{ probability: 1, distribution: zeroDist(), nextCooldown: cd - 1 }];
    const opp = opportunity(attacker);
    const options = [];
    if (opp < 1) options.push({ probability: 1 - opp, distribution: zeroDist(), nextCooldown: 0 });
    if (opp > 0) {
      options.push({
        probability: opp,
        distribution: multiPackageDistribution(attacker, packages, targetDefense, caps, cache),
        nextCooldown: Math.max(0, intish(attacker.actionCost, 1) - 1),
      });
    }
    return options;
  }

  function makePistolUnit() {
    const s = state.settings;
    return {
      id: "global-pistol",
      name: "Pistol",
      unitType: "Normal",
      role: "Ranged",
      attacks: s.pistolAttacks,
      opportunity: s.pistolOpportunity,
      actionCost: s.pistolActionCost,
      hitOn: s.pistolHitOn,
      critOn: s.pistolCritOn,
      cascadeOn6: true,
      outputType: "Normal",
      outputDivisor: 1,
      durability: 1,
      diesAny: true,
      armor: 0,
      helmet: 0,
      shield: 0,
      cover: 0,
      ignoreArmor: false,
      ignoreHelmet: false,
      ignoreShield: false,
      ignoreCover: false,
    };
  }

  function attackCapsForDefender(defender, defenderAlive) {
    const alive = Math.max(0, intish(defenderAlive));
    if (defender.diesAny) return { hits: alive, crits: alive };
    return { hits: 0, crits: alive * Math.max(1, intish(defender.durability, 1)) };
  }

  function killsFromOutcome(defender, defenderAlive, hits, crits) {
    const alive = Math.max(0, intish(defenderAlive));
    if (alive <= 0) return 0;
    if (defender.diesAny) return Math.min(alive, Math.max(0, intish(hits) + intish(crits)));
    return Math.min(alive, Math.floor(Math.max(0, intish(crits)) / Math.max(1, intish(defender.durability, 1))));
  }

  function battleUnitSignature(u) {
    return [
      u.id, u.attacks, u.opportunity, u.actionCost, u.hitOn, u.critOn, !!u.cascadeOn6,
      u.outputType, u.outputDivisor, u.durability, !!u.diesAny,
      u.armor, u.helmet, u.shield, u.cover,
      !!u.ignoreArmor, !!u.ignoreHelmet, !!u.ignoreShield, !!u.ignoreCover,
    ].join(":");
  }

  function battleCacheKey(unitA, countA, unitB, countB) {
    return JSON.stringify({
      a: battleUnitSignature(unitA),
      b: battleUnitSignature(unitB),
      countA: intish(countA),
      countB: intish(countB),
      maxTurns: intish(state.settings.maxTurns, 60),
    });
  }

  function rememberBattleResult(cacheKey, result) {
    battleResultCache.set(cacheKey, result);
    if (battleResultCache.size > MAX_BATTLE_CACHE_ENTRIES) {
      battleResultCache.delete(battleResultCache.keys().next().value);
    }
    return result;
  }

  function canActivelyAttack(u, count) {
    return intish(count) > 0 && intish(u.attacks, 1) > 0 && opportunity(u) > 0;
  }

  function battleBetweenUnits(unitA, countA, unitB, countB) {
    const startA = intish(countA);
    const startB = intish(countB);
    if (startA <= 0 && startB <= 0) return { scoreA: 0.5, scoreB: 0.5, aWin: 0, bWin: 0, draw: 1, unresolved: 0, turns: 0 };
    if (startA <= 0) return { scoreA: 0, scoreB: 1, aWin: 0, bWin: 1, draw: 0, unresolved: 0, turns: 0 };
    if (startB <= 0) return { scoreA: 1, scoreB: 0, aWin: 1, bWin: 0, draw: 0, unresolved: 0, turns: 0 };
    if (!canActivelyAttack(unitA, startA) && !canActivelyAttack(unitB, startB)) {
      return { scoreA: 0, scoreB: 0, aWin: 0, bWin: 0, draw: 0, unresolved: 1, turns: 0 };
    }

    const cacheKey = battleCacheKey(unitA, startA, unitB, startB);
    if (battleResultCache.has(cacheKey)) return battleResultCache.get(cacheKey);

    const cache = new Map();
    let states = new Map([[`${startA}|${startB}|0|0`, 1]]);
    let aWin = 0, bWin = 0, draw = 0, turnsUsed = 0;
    const maxTurns = intish(state.settings.maxTurns, 60);

    for (let turn = 1; turn <= maxTurns; turn++) {
      const nextStates = new Map();
      turnsUsed = turn;

      for (const [stateKey, stateProb] of states.entries()) {
        const [aliveA, aliveB, cooldownA, cooldownB] = stateKey.split("|").map(Number);
        const aPackages = aliveA * Math.max(0, intish(unitA.attacks, 1));
        const bPackages = aliveB * Math.max(0, intish(unitB.attacks, 1));

        const aOptions = sideOptions(unitA, aPackages, defenseModifierForAttack(unitA, unitB), attackCapsForDefender(unitB, aliveB), cooldownA, cache);
        const bOptions = sideOptions(unitB, bPackages, defenseModifierForAttack(unitB, unitA), attackCapsForDefender(unitA, aliveA), cooldownB, cache);

        for (const ao of aOptions) {
          for (const bo of bOptions) {
            const optionProb = stateProb * ao.probability * bo.probability;
            if (optionProb <= 0) continue;
            for (const [aOutcomeKey, aOutcomeProb] of ao.distribution.entries()) {
              const [aHits, aCrits] = parseKey(aOutcomeKey);
              const bKilled = killsFromOutcome(unitB, aliveB, aHits, aCrits);
              const bRemaining = aliveB - bKilled;
              for (const [bOutcomeKey, bOutcomeProb] of bo.distribution.entries()) {
                const [bHits, bCrits] = parseKey(bOutcomeKey);
                const aKilled = killsFromOutcome(unitA, aliveA, bHits, bCrits);
                const aRemaining = aliveA - aKilled;
                const p = optionProb * aOutcomeProb * bOutcomeProb;
                if (aRemaining <= 0 && bRemaining <= 0) draw += p;
                else if (bRemaining <= 0) aWin += p;
                else if (aRemaining <= 0) bWin += p;
                else addToMap(nextStates, `${aRemaining}|${bRemaining}|${ao.nextCooldown}|${bo.nextCooldown}`, p);
              }
            }
          }
        }
      }

      const unresolved = [...nextStates.values()].reduce((a, b) => a + b, 0);
      states = nextStates;
      if (unresolved < EPSILON) break;
    }

    const unresolved = [...states.values()].reduce((a, b) => a + b, 0);
    return rememberBattleResult(cacheKey, { scoreA: aWin + draw * 0.5, scoreB: bWin + draw * 0.5, aWin, bWin, draw, unresolved, turns: turnsUsed });
  }

  function interpolateCurve(curve, target) {
    const targetWinRate = clamp01(Number(target));
    let floor = null, ceiling = null, interpolated = null;
    for (let i = 1; i < curve.length; i++) {
      if (curve[i - 1].winRate <= targetWinRate && curve[i].winRate >= targetWinRate) {
        floor = curve[i - 1];
        ceiling = curve[i];
        const denom = ceiling.winRate - floor.winRate;
        interpolated = denom === 0 ? ceiling.count : floor.count + (targetWinRate - floor.winRate) / denom;
        break;
      }
    }
    return { curve, floor, ceiling, interpolated };
  }

  function computePistolCurve(selectedUnit) {
    const maxN = intish(state.settings.maxPistolCount, 25);
    const pistol = makePistolUnit();
    const curve = [];
    for (let n = 0; n <= maxN; n++) {
      const r = battleBetweenUnits(pistol, n, selectedUnit, 1);
      curve.push({ count: n, winRate: r.scoreA, aWin: r.aWin, bWin: r.bWin, draw: r.draw, unresolved: r.unresolved, turns: r.turns });
      if (n > 0 && shouldStopCountSearch(r.scoreA, state.settings.targetWinRate)) break;
    }
    const out = interpolateCurve(curve, state.settings.targetWinRate);
    out.stoppedEarly = curve.length && curve[curve.length - 1].count < maxN;
    out.stopReason = out.stoppedEarly ? `Stopped after reaching ${stopSearchLabel()}` : "";
    return out;
  }

  function computeDuelCountCurve(attacker, defender, defenderCount) {
    const maxN = intish(state.settings.maxDuelCount, 20);
    const curve = [];
    for (let n = 0; n <= maxN; n++) {
      const r = battleBetweenUnits(attacker, n, defender, defenderCount);
      curve.push({ count: n, winRate: r.scoreA, aWin: r.aWin, bWin: r.bWin, draw: r.draw, unresolved: r.unresolved, turns: r.turns });
      if (n > 0 && shouldStopCountSearch(r.scoreA, state.settings.targetWinRate)) break;
    }
    const out = interpolateCurve(curve, state.settings.targetWinRate);
    out.stoppedEarly = curve.length && curve[curve.length - 1].count < maxN;
    out.stopReason = out.stoppedEarly ? `Stopped after reaching ${stopSearchLabel()}` : "";
    return out;
  }

  function ratioText(a, b) {
    if (!Number.isFinite(a) || !Number.isFinite(b) || b === 0) return "—";
    return num(a / b);
  }

  function countSearchStopRate() {
    // Stop once the count curve is already effectively won. If the user raises
    // Target Win Rate above this, continue until the higher target is reached.
    const stopAt = Number(state.settings.stopSearchAtWinRate);
    return clamp(Number.isFinite(stopAt) ? stopAt : 0.99, 0.5, 1);
  }

  function shouldStopCountSearch(winRate, targetWinRate) {
    const target = clamp01(Number(targetWinRate));
    const stopAt = Math.max(target, countSearchStopRate());
    return Number(winRate) >= stopAt;
  }

  function stopSearchLabel() {
    return `${pct(countSearchStopRate())} win score`;
  }

  function targetWinLabel() {
    return pct(clamp01(Number(state.settings.targetWinRate)));
  }


  function durableKillChances(u) {
    return DURABILITY_TARGETS.map((d) => {
      const dist = readyTurnDistribution(u, intish(u.attacks, 1), 0, { hits: 0, crits: d });
      let chance = 0;
      for (const [k, p] of dist.entries()) {
        const [, crits] = parseKey(k);
        if (crits >= d) chance += p;
      }
      return { durability: d, chance };
    });
  }

  function combatEVs(u) {
    const pistol = makePistolUnit();
    const evCap = { hits: 80, crits: 80 };
    const pistolStats = distributionStats(readyTurnDistribution(pistol, intish(pistol.attacks, 1), 0, evCap));
    const unitStats = distributionStats(readyTurnDistribution(u, intish(u.attacks, 1), 0, evCap));
    return {
      pistolNormalKillEV: pistolStats.kills,
      unitNormalKillEV: unitStats.kills,
      offensiveEquivalent: pistolStats.kills > 0 ? unitStats.kills / pistolStats.kills : null,
      pistolCritEV: pistolStats.crits,
      unitCritEV: unitStats.crits,
      critEquivalent: pistolStats.crits > 0 ? unitStats.crits / pistolStats.crits : null,
    };
  }

  function finalPoints(relativeValue, u) {
    if (!Number.isFinite(relativeValue)) return null;
    const weightedAdjustment = Number(u.situationalAdjustment || 0) * clamp01(Number(u.situationalFrequency || 0));
    const adjusted = relativeValue + weightedAdjustment;
    const final = adjusted * Number(state.settings.pointsPerPistol || 10);
    return { raw: relativeValue, weightedAdjustment, adjusted, final, rounded: Math.round(final) };
  }

  function riskWarnings(unitA, countA, unitB, countB, includeCurve = false) {
    const aPackages = intish(countA) * intish(unitA.attacks, 1);
    const bPackages = intish(countB) * intish(unitB.attacks, 1);
    const highPackages = Math.max(aPackages, bPackages);
    const warnings = [];
    if (highPackages > 80) warnings.push(`This setup can be slow: one side may roll up to ${highPackages} attack packages in one round.`);
    if (state.settings.maxTurns > 100) warnings.push("Max Battle Turns is high. Lower it if the browser pauses or becomes unresponsive.");
    if (includeCurve && state.settings.maxDuelCount > 60) warnings.push("Max Duel Count is high. The curve runs many complete battles, so this can get expensive.");
    if (includeCurve && state.settings.maxBalanceCount > 150) warnings.push("Max Balance Count is high. Point balancing can search past 100, but it will now stop early after the win chance is already effectively certain.");
    if (includeCurve) warnings.push(`Count searches stop early after reaching ${stopSearchLabel()} unless the target win rate is higher.`);
    return warnings;
  }

  function stat(label, value, sub = "") {
    return `<div class="stat"><div class="label">${escapeHtml(label)}</div><div class="value">${escapeHtml(value)}</div>${sub ? `<div class="sub">${escapeHtml(sub)}</div>` : ""}</div>`;
  }

  function table(rows) {
    return `<table><tbody>${rows.map(([a, b]) => `<tr><td>${escapeHtml(a)}</td><td>${escapeHtml(b)}</td></tr>`).join("")}</tbody></table>`;
  }

  function warningHtml(list) {
    return list.map((w) => `<div class="warning">${escapeHtml(w)}</div>`).join("");
  }

  function computeChartFrame(data, opts = {}) {
    const frameEnabled = opts.autoFrame !== false;
    if (!frameEnabled || !Array.isArray(data) || data.length < 2) {
      return { startIndex: 0, endIndex: Math.max(0, (data || []).length - 1) };
    }

    const onePercent = 0.01;
    const ninetyNinePercent = 0.99;
    let startIndex = data.findIndex((d) => Number(d.winRate) >= onePercent);
    if (startIndex < 0) startIndex = 0;

    let endIndex = data.findIndex((d) => Number(d.winRate) >= ninetyNinePercent);
    if (endIndex < 0) endIndex = data.length - 1;

    // Include a little context before 1% and after 99%, so the curve does not sit directly on the edges.
    startIndex = Math.max(0, startIndex - 1);
    endIndex = Math.min(data.length - 1, endIndex + 1);

    // If the interesting range is tiny, widen it enough to be readable.
    while (endIndex - startIndex < 4 && (startIndex > 0 || endIndex < data.length - 1)) {
      if (startIndex > 0) startIndex--;
      if (endIndex < data.length - 1) endIndex++;
    }

    return { startIndex, endIndex };
  }

  function bindChartHover(canvas) {
    if (canvas.dataset.hoverBound === "true") return;
    canvas.dataset.hoverBound = "true";

    let latestEvent = null;
    let hoverFrame = 0;

    function processHover() {
      hoverFrame = 0;
      const event = latestEvent;
      if (!event) return;
      const meta = chartHoverState.get(canvas);
      if (!meta || !meta.data.length) return;
      const rect = canvas.getBoundingClientRect();
      const mouseX = (event.clientX - rect.left) * (canvas.width / rect.width);
      const { padL, padR, plotW, xMin, xMax, startIndex, endIndex } = meta.frame;
      const clampedX = clamp(mouseX, padL, canvas.width - padR);
      const xRatio = plotW <= 0 ? 0 : (clampedX - padL) / plotW;
      const xValue = xMin + xRatio * (xMax - xMin);

      let nearestIndex = startIndex;
      let nearestDistance = Infinity;
      for (let i = startIndex; i <= endIndex; i++) {
        const distance = Math.abs(meta.data[i].count - xValue);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearestIndex = i;
        }
      }
      drawChart(canvas, meta.data, { ...meta.opts, hoverIndex: nearestIndex });
    }

    canvas.addEventListener("mousemove", (event) => {
      latestEvent = event;
      if (hoverFrame) return;
      hoverFrame = requestAnimationFrame(processHover);
    });

    canvas.addEventListener("mouseleave", () => {
      latestEvent = null;
      if (hoverFrame) cancelAnimationFrame(hoverFrame);
      hoverFrame = 0;
      const meta = chartHoverState.get(canvas);
      if (!meta) return;
      drawChart(canvas, meta.data, meta.opts);
    });
  }

  function decimateChartData(visible, maxPoints = 180) {
    if (!Array.isArray(visible) || visible.length <= maxPoints) return visible;
    const out = [];
    const step = Math.ceil(visible.length / maxPoints);
    for (let i = 0; i < visible.length; i += step) out.push(visible[i]);
    const last = visible[visible.length - 1];
    if (out[out.length - 1] !== last) out.push(last);
    return out;
  }

  function drawChart(canvas, data, opts = {}) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;
    const cleanOpts = { ...opts };
    const hoverIndex = Number.isInteger(cleanOpts.hoverIndex) ? cleanOpts.hoverIndex : null;
    delete cleanOpts.hoverIndex;

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    if (!Array.isArray(data) || data.length === 0) {
      ctx.fillStyle = "#64748b";
      ctx.font = "13px system-ui";
      ctx.fillText("No chart data", 20, 30);
      return;
    }

    const padL = 58, padR = 22, padT = 22, padB = 46;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const frame = computeChartFrame(data, cleanOpts);
    const startIndex = frame.startIndex;
    const endIndex = frame.endIndex;
    const visible = data.slice(startIndex, endIndex + 1);
    const plotData = decimateChartData(visible, cleanOpts.maxChartPoints || 180);
    const xMin = Math.min(...visible.map((d) => Number(d.count)));
    const rawXMax = Math.max(...visible.map((d) => Number(d.count)));
    const xMax = rawXMax === xMin ? xMin + 1 : rawXMax;
    const yMax = 100;

    const xFor = (count) => padL + ((count - xMin) / (xMax - xMin)) * plotW;
    const yFor = (value) => padT + plotH - clamp01(value) * plotH;

    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    ctx.font = "12px system-ui";
    ctx.fillStyle = "#64748b";

    for (let i = 0; i <= 5; i++) {
      const y = padT + plotH - (i / 5) * plotH;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(width - padR, y); ctx.stroke();
      ctx.fillText(`${i * 20}%`, 10, y + 4);
    }

    // The chart auto-frames the X axis around the 1%→99% win region.
    // These guide lines show that framing target directly on the probability axis.
    ctx.save();
    ctx.strokeStyle = "#cbd5e1";
    ctx.setLineDash([3, 5]);
    [0.01, 0.99].forEach((v) => {
      const y = yFor(v);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(width - padR, y); ctx.stroke();
    });
    ctx.restore();

    const tickCount = 5;
    for (let i = 0; i <= tickCount; i++) {
      const xVal = xMin + (i / tickCount) * (xMax - xMin);
      const x = xFor(xVal);
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, height - padB); ctx.stroke();
      ctx.fillStyle = "#64748b";
      ctx.fillText(String(Math.round(xVal)), x - 7, height - 16);
    }

    function line(key, color, widthLine) {
      ctx.strokeStyle = color;
      ctx.lineWidth = widthLine;
      ctx.beginPath();
      plotData.forEach((d, i) => {
        const x = xFor(Number(d.count));
        const y = yFor(Number(d[key] || 0));
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    line("winRate", cleanOpts.winColor || "#2563eb", 3);
    line("unresolved", "#94a3b8", 2);

    const target = clamp01(Number(state.settings.targetWinRate));
    const yTarget = yFor(target);
    ctx.strokeStyle = "#f59e0b";
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(padL, yTarget); ctx.lineTo(width - padR, yTarget); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#92400e";
    ctx.fillText(`Target ${pct(target)}`, padL + 8, yTarget - 8);

    ctx.fillStyle = "#334155";
    ctx.fillText(cleanOpts.xLabel || "Count", width / 2 - 22, height - 5);
    ctx.fillStyle = cleanOpts.winColor || "#2563eb";
    ctx.fillText(cleanOpts.winLabel || "Win score", width - 205, 20);
    ctx.fillStyle = "#94a3b8";
    ctx.fillText("Unresolved", width - 110, 20);

    if (startIndex > 0 || endIndex < data.length - 1 || plotData.length < visible.length) {
      ctx.fillStyle = "#64748b";
      ctx.font = "11px system-ui";
      const notes = [];
      if (startIndex > 0 || endIndex < data.length - 1) notes.push("Auto-framed 1%–99%");
      if (plotData.length < visible.length) notes.push(`displaying ${plotData.length}/${visible.length} points`);
      ctx.fillText(notes.join(" · "), padL + 8, padT + 16);
    }

    if (hoverIndex !== null && data[hoverIndex]) {
      const d = data[hoverIndex];
      const x = xFor(Number(d.count));
      const y = yFor(Number(d.winRate || 0));
      ctx.save();
      ctx.strokeStyle = "rgba(15, 23, 42, .35)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, height - padB); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = cleanOpts.winColor || "#2563eb";
      ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();

      const lines = [
        `${cleanOpts.xLabel || "Count"}: ${d.count}`,
        `Win score: ${pct(d.winRate)}`,
      ];
      if (Number.isFinite(d.aWin)) lines.push(`True win: ${pct(d.aWin)}`);
      if (Number.isFinite(d.draw)) lines.push(`Draw: ${pct(d.draw)}`);
      if (Number.isFinite(d.unresolved)) lines.push(`Unresolved: ${pct(d.unresolved)}`);

      ctx.font = "12px system-ui";
      const boxW = Math.max(...lines.map((line) => ctx.measureText(line).width)) + 22;
      const boxH = 22 + lines.length * 17;
      let boxX = x + 12;
      let boxY = y - boxH - 10;
      if (boxX + boxW > width - 8) boxX = x - boxW - 12;
      if (boxY < 8) boxY = y + 12;

      ctx.fillStyle = "rgba(15, 23, 42, .94)";
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 10);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      lines.forEach((line, i) => ctx.fillText(line, boxX + 11, boxY + 21 + i * 17));
      ctx.restore();
    }

    chartHoverState.set(canvas, {
      data,
      opts: cleanOpts,
      frame: { padL, padR, plotW, xMin, xMax, startIndex, endIndex },
    });
    bindChartHover(canvas);
  }

  async function runValuation(runId = startRun("value")) {
    const u = getSelectedUnit();
    const warnings = riskWarnings(makePistolUnit(), state.settings.maxPistolCount, u, 1, false);
    $("valueWarnings").innerHTML = progressHtml(`Pistol valuation: pistols needed to defeat 1 ${u.name}`, 0, state.settings.maxPistolCount, "starting", warnings);
    $("valueStats").innerHTML = [
      stat("Calculating", "…", "Pistol-equivalent valuation is running"),
      stat("Search Limit", String(state.settings.maxPistolCount), "Max Pistol Count"),
      stat("Auto-Stop", stopSearchLabel(), "Stops high-count tail"),
      stat("Status", "Working", "Interact with menus/buttons to cancel and restart"),
    ].join("");

    const result = await computePistolCurveIncremental(
      u,
      "value",
      runId,
      ({ current, max, curve }) => {
        if (!isRunCurrent("value", runId)) return;
        $("valueWarnings").innerHTML = progressHtml(`Pistol valuation: pistols needed to defeat 1 ${u.name}`, current, max, curve.length ? `latest ${pct(curve[curve.length - 1].winRate)}` : "starting", warnings);
        if (curve.length > 1 && shouldRedrawProgressChart(current, max)) {
          drawChart($("valueChart"), curve, { xLabel: "Pistol Count", winLabel: "Pistol score", maxChartPoints: 150 });
        }
      }
    );
    if (!result || !isRunCurrent("value", runId)) return;

    const evs = combatEVs(u);
    const points = finalPoints(result.interpolated, u);
    const finalPoint = result.curve[result.curve.length - 1];
    $("valueWarnings").innerHTML = completeHtml("Pistol valuation finished", [
      `Evaluated ${result.curve.length} count values and ended at ${finalPoint ? pct(finalPoint.winRate) : "—"}.`,
      result.stopReason || `Searched to max count ${state.settings.maxPistolCount}.`,
    ], warnings);
    $("valueStats").innerHTML = [
      stat(`Pistol Units to ${targetWinLabel()}`, result.interpolated === null ? `>${state.settings.maxPistolCount}` : num(result.interpolated), "Main relative value"),
      stat("Final Relative Value", points ? num(points.adjusted) : "—", "Raw + weighted situational adjustment"),
      stat("Final Points", points ? num(points.final, 1) : "—", points ? `Rounded: ${points.rounded}` : "Increase max pistol count"),
      stat("Ceiling Unresolved", result.ceiling ? pct(result.ceiling.unresolved) : "—", "Should be near 0"),
    ].join("");

    $("valueTable").innerHTML = table([
      ["Pistol Normal Kill EV / Turn", num(evs.pistolNormalKillEV)],
      ["Unit Normal Kill EV / Turn", num(evs.unitNormalKillEV)],
      ["Offensive Pistol Equivalent", num(evs.offensiveEquivalent)],
      ["Pistol Crit EV / Turn", num(evs.pistolCritEV)],
      ["Unit Crit EV / Turn", num(evs.unitCritEV)],
      ["Crit-Pressure Pistol Equivalent", num(evs.critEquivalent)],
      ["Floor Count / Win Rate", result.floor ? `${result.floor.count} / ${pct(result.floor.winRate)}` : "—"],
      ["Ceiling Count / Win Rate", result.ceiling ? `${result.ceiling.count} / ${pct(result.ceiling.winRate)}` : "—"],
      [`Interpolated ${targetWinLabel()} Pistol Equivalent`, result.interpolated === null ? "Not reached" : num(result.interpolated)],
      ["Count search stop rule", result.stopReason || `Searched to max count ${state.settings.maxPistolCount}`],
    ]);

    const durable = durableKillChances(u);
    $("durableGrid").innerHTML = durable.map((d) => `<div class="durableCard"><div class="d">Durability ${d.durability}</div><div class="p">${pct(d.chance)}</div></div>`).join("");
    drawChart($("valueChart"), result.curve, { xLabel: "Pistol Count", winLabel: "Pistol score", maxChartPoints: 180 });
  }

  async function runDuel(runId = startRun("duel")) {
    const a = getUnit(state.duelAId);
    const b = getUnit(state.duelBId);
    const countA = intish(state.duelACount, 1);
    const countB = intish(state.duelBCount, 1);
    const warnings = riskWarnings(a, countA, b, countB, true);
    $("duelWarnings").innerHTML = progressHtml(`Duel: ${countA} ${a.name} vs ${countB} ${b.name}`, 0, state.settings.maxDuelCount, "starting", warnings);
    $("duelStats").innerHTML = [
      stat("Calculating", "…", "Direct duel and count curves are running"),
      stat("Side A", `${countA} ${a.name}`, ""),
      stat("Side B", `${countB} ${b.name}`, ""),
      stat("Status", "Working", "Interact with menus/buttons to cancel and restart"),
    ].join("");

    await yieldToBrowser();
    if (!isRunCurrent("duel", runId)) return;
    const direct = battleBetweenUnits(a, countA, b, countB);
    if (!isRunCurrent("duel", runId)) return;

    const leader = direct.scoreA > direct.scoreB ? a.name : direct.scoreB > direct.scoreA ? b.name : "Dead even";
    $("duelStats").innerHTML = [
      stat("Side A Score", pct(direct.scoreA), `${countA} ${a.name}`),
      stat("Side B Score", pct(direct.scoreB), `${countB} ${b.name}`),
      stat("Draw Chance", pct(direct.draw), "Both die same round"),
      stat("Edge", leader, `Unresolved: ${pct(direct.unresolved)}`),
    ].join("");
    $("duelTable").innerHTML = table([
      [`${a.name} true win chance`, pct(direct.aWin)],
      [`${b.name} true win chance`, pct(direct.bWin)],
      ["Draw counted as half-win", pct(direct.draw)],
      ["Unresolved after max turns", pct(direct.unresolved)],
      ["Count curves", "Calculating Side A curve…"],
    ]);

    const aCurve = await computeDuelCountCurveIncremental(
      a,
      b,
      countB,
      state.settings.maxDuelCount,
      "duel",
      runId,
      ({ current, max, curve }) => {
        if (!isRunCurrent("duel", runId)) return;
        $("duelWarnings").innerHTML = progressHtml(`Duel curve: ${a.name}s needed to defeat ${countB} ${b.name}`, current, max, curve.length ? `latest ${pct(curve[curve.length - 1].winRate)}` : "starting", warnings);
        if (curve.length > 1 && shouldRedrawProgressChart(current, max)) {
          drawChart($("duelChart"), curve, { xLabel: `${a.name} Count`, winLabel: `${a.name} score`, winColor: "#7c3aed", maxChartPoints: 150 });
        }
      }
    );
    if (!aCurve || !isRunCurrent("duel", runId)) return;

    const bCurve = await computeDuelCountCurveIncremental(
      b,
      a,
      countA,
      state.settings.maxDuelCount,
      "duel",
      runId,
      ({ current, max, curve }) => {
        if (!isRunCurrent("duel", runId)) return;
        $("duelWarnings").innerHTML = progressHtml(`Reverse duel curve: ${b.name}s needed to defeat ${countA} ${a.name}`, current, max, curve.length ? `latest ${pct(curve[curve.length - 1].winRate)}` : "starting", warnings);
      }
    );
    if (!bCurve || !isRunCurrent("duel", runId)) return;

    const finalA = aCurve.curve[aCurve.curve.length - 1];
    $("duelWarnings").innerHTML = completeHtml("Duel calculation finished", [
      `Side A curve evaluated ${aCurve.curve.length} count values and ended at ${finalA ? pct(finalA.winRate) : "—"}.`,
      aCurve.stopReason || `Side A curve reached Max Duel Count ${state.settings.maxDuelCount}.`,
      bCurve.stopReason || `Side B curve reached Max Duel Count ${state.settings.maxDuelCount}.`,
    ], warnings);

    $("duelTable").innerHTML = table([
      [`${a.name} true win chance`, pct(direct.aWin)],
      [`${b.name} true win chance`, pct(direct.bWin)],
      ["Draw counted as half-win", pct(direct.draw)],
      ["Unresolved after max turns", pct(direct.unresolved)],
      [`${a.name}s to ${targetWinLabel()} defeat ${countB} ${b.name}`, aCurve.interpolated === null ? `>${state.settings.maxDuelCount}` : num(aCurve.interpolated)],
      [`${b.name}s to ${targetWinLabel()} defeat ${countA} ${a.name}`, bCurve.interpolated === null ? `>${state.settings.maxDuelCount}` : num(bCurve.interpolated)],
      ["Side A count search stop", aCurve.stopReason || `Searched to max count ${state.settings.maxDuelCount}`],
      ["Side B count search stop", bCurve.stopReason || `Searched to max count ${state.settings.maxDuelCount}`],
    ]);

    drawChart($("duelChart"), aCurve.curve, { xLabel: `${a.name} Count`, winLabel: `${a.name} score`, winColor: "#7c3aed", maxChartPoints: 180 });
  }


  function progressHtml(title, current, max, details = "", warnings = []) {
    const safeMax = Math.max(1, Number(max) || 1);
    const percentDone = clamp((Number(current) || 0) / safeMax, 0, 1);
    const warningBits = warnings.map((w) => `<div class="progressNote">${escapeHtml(w)}</div>`).join("");
    return `<div class="warning progressWarning">
      <div class="progressTitle">${escapeHtml(title)}</div>
      <div class="progressMeta">Count ${escapeHtml(current)} / ${escapeHtml(max)}${details ? ` · ${escapeHtml(details)}` : ""}</div>
      <div class="progressTrack"><div class="progressFill" style="width:${(percentDone * 100).toFixed(1)}%"></div></div>
      ${warningBits}
    </div>`;
  }

  function completeHtml(title, details = [], warnings = []) {
    const detailBits = details.map((d) => `<div class="progressNote">${escapeHtml(d)}</div>`).join("");
    const warningBits = warnings.map((w) => `<div class="progressNote muted">${escapeHtml(w)}</div>`).join("");
    return `<div class="completeBox">
      <div class="progressTitle">✓ ${escapeHtml(title)}</div>
      ${detailBits}
      ${warningBits}
    </div>`;
  }

  function shouldRedrawProgressChart(current, max) {
    const m = Math.max(1, Number(max) || 1);
    if (current <= 1 || current >= m) return true;
    if (m > 300) return current % 25 === 0;
    if (m > 120) return current % 10 === 0;
    return current % 5 === 0;
  }

  function yieldToBrowser() {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  function battleWorkerMain() {
    "use strict";
    const EPSILON = 1e-12;
    const PAIR_KEY_BASE = 1000000;
    const MAX_BATTLE_CACHE_ENTRIES = 600;

    function clamp(n, min, max) {
      const v = Number(n);
      return Math.max(min, Math.min(max, Number.isFinite(v) ? v : min));
    }
    function clamp01(n) { return clamp(n, 0, 1); }
    function intish(n, fallback = 0) {
      const v = Number(n);
      if (!Number.isFinite(v)) return fallback;
      return Math.max(0, Math.floor(v));
    }
    function pct(n) { return Number.isFinite(n) ? `${(n * 100).toFixed(2)}%` : "--"; }
    function key(h, c) { return h * PAIR_KEY_BASE + c; }
    function parseKey(k) { return [Math.floor(k / PAIR_KEY_BASE), k % PAIR_KEY_BASE]; }
    function addToMap(map, k, p) { if (p > 0) map.set(k, (map.get(k) || 0) + p); }
    function zeroDist() { return new Map([[key(0, 0), 1]]); }
    function opportunity(u) { return clamp01(Number(u.opportunity)); }
    function defenseModifierForAttack(attacker, defender) {
      const inCover = intish(defender.cover) > 0;
      let modifier = 0;
      if (!attacker.ignoreCover) modifier += intish(defender.cover);
      if (!inCover && !attacker.ignoreArmor) modifier += intish(defender.armor);
      if (!attacker.ignoreHelmet) modifier += intish(defender.helmet);
      if (!inCover && !attacker.ignoreShield) modifier += intish(defender.shield);
      return modifier;
    }
    function rollOutcome(roll, attacker, targetDefense = 0) {
      const outputType = attacker.outputType || "Normal";
      const divisor = Math.max(1, Number(attacker.outputDivisor) || 1);
      const hitOn = Number(attacker.hitOn) + Number(targetDefense || 0);
      const critOn = Number(attacker.critOn);
      const naturalSix = roll === 6;
      const cascades = !!attacker.cascadeOn6 && naturalSix;

      if (outputType === "Roll/2 Hits") {
        return { hits: Math.floor(roll / divisor), crits: naturalSix ? 1 : 0, cascades };
      }
      if (outputType === "Roll/3 Crits") {
        return { hits: 0, crits: Math.floor(roll / divisor), cascades };
      }
      if (outputType === "Fixed Hits") {
        const crit = roll >= critOn || naturalSix;
        const hit = roll >= hitOn || crit;
        return { hits: hit ? divisor : 0, crits: crit ? 1 : 0, cascades };
      }
      if (outputType === "Fixed Crits") {
        const crit = roll >= critOn || naturalSix;
        const hit = roll >= hitOn && !crit;
        return { hits: hit ? 1 : 0, crits: crit ? divisor : 0, cascades };
      }

      const crit = roll >= critOn || naturalSix;
      const hit = roll >= hitOn && !crit;
      return { hits: hit ? 1 : 0, crits: crit ? 1 : 0, cascades };
    }
    function packageDistribution(attacker, targetDefense, caps) {
      const capH = Math.max(0, intish(caps.hits));
      const capC = Math.max(0, intish(caps.crits));
      const finalDist = new Map();
      let pending = new Map([[key(0, 0), 1]]);

      for (let depth = 0; depth < 220; depth++) {
        const nextPending = new Map();
        let pendingMass = 0;
        for (const [stateKey, stateProb] of pending.entries()) {
          const [h0, c0] = parseKey(stateKey);
          for (let roll = 1; roll <= 6; roll++) {
            const out = rollOutcome(roll, attacker, targetDefense);
            const h = Math.min(capH, h0 + out.hits);
            const c = Math.min(capC, c0 + out.crits);
            const p = stateProb / 6;
            const k = key(h, c);
            if (out.cascades && !(h === capH && c === capC)) {
              addToMap(nextPending, k, p);
              pendingMass += p;
            } else {
              addToMap(finalDist, k, p);
            }
          }
        }
        pending = nextPending;
        if (pendingMass < EPSILON) break;
      }

      for (const [stateKey, p] of pending.entries()) addToMap(finalDist, stateKey, p);
      return finalDist;
    }
    function convolve(a, b, caps) {
      const capH = Math.max(0, intish(caps.hits));
      const capC = Math.max(0, intish(caps.crits));
      const out = new Map();
      for (const [ka, pa] of a.entries()) {
        const [ha, ca] = parseKey(ka);
        for (const [kb, pb] of b.entries()) {
          const [hb, cb] = parseKey(kb);
          addToMap(out, key(Math.min(capH, ha + hb), Math.min(capC, ca + cb)), pa * pb);
        }
      }
      return out;
    }
    function convolvePower(baseDist, count, caps) {
      let n = intish(count);
      let result = zeroDist();
      let base = baseDist;
      while (n > 0) {
        if (n % 2 === 1) result = convolve(result, base, caps);
        n = Math.floor(n / 2);
        if (n > 0) base = convolve(base, base, caps);
      }
      return result;
    }
    function multiPackageDistribution(attacker, packages, targetDefense, caps, cache) {
      const count = intish(packages);
      if (count <= 0) return zeroDist();
      const baseSig = JSON.stringify({
        id: attacker.id,
        name: attacker.name,
        hitOn: attacker.hitOn,
        critOn: attacker.critOn,
        cascadeOn6: attacker.cascadeOn6,
        outputType: attacker.outputType,
        outputDivisor: attacker.outputDivisor,
        targetDefense,
        caps,
      });
      const sig = `${count}:${baseSig}`;
      if (cache && cache.has(sig)) return cache.get(sig);
      const oneSig = `one:${baseSig}`;
      const one = cache && cache.has(oneSig) ? cache.get(oneSig) : packageDistribution(attacker, targetDefense, caps);
      if (cache && !cache.has(oneSig)) cache.set(oneSig, one);
      const dist = convolvePower(one, count, caps);
      if (cache) cache.set(sig, dist);
      return dist;
    }
    function sideOptions(attacker, packages, targetDefense, caps, cooldown, cache) {
      const cd = intish(cooldown);
      if (cd > 0) return [{ probability: 1, distribution: zeroDist(), nextCooldown: cd - 1 }];
      const opp = opportunity(attacker);
      const options = [];
      if (opp < 1) options.push({ probability: 1 - opp, distribution: zeroDist(), nextCooldown: 0 });
      if (opp > 0) {
        options.push({
          probability: opp,
          distribution: multiPackageDistribution(attacker, packages, targetDefense, caps, cache),
          nextCooldown: Math.max(0, intish(attacker.actionCost, 1) - 1),
        });
      }
      return options;
    }
    function attackCapsForDefender(defender, defenderAlive) {
      const alive = Math.max(0, intish(defenderAlive));
      if (defender.diesAny) return { hits: alive, crits: alive };
      return { hits: 0, crits: alive * Math.max(1, intish(defender.durability, 1)) };
    }
    function killsFromOutcome(defender, defenderAlive, hits, crits) {
      const alive = Math.max(0, intish(defenderAlive));
      if (alive <= 0) return 0;
      if (defender.diesAny) return Math.min(alive, Math.max(0, intish(hits) + intish(crits)));
      return Math.min(alive, Math.floor(Math.max(0, intish(crits)) / Math.max(1, intish(defender.durability, 1))));
    }
    function battleUnitSignature(u) {
      return [
        u.id, u.attacks, u.opportunity, u.actionCost, u.hitOn, u.critOn, !!u.cascadeOn6,
        u.outputType, u.outputDivisor, u.durability, !!u.diesAny,
        u.armor, u.helmet, u.shield, u.cover,
        !!u.ignoreArmor, !!u.ignoreHelmet, !!u.ignoreShield, !!u.ignoreCover,
      ].join(":");
    }
    function battleCacheKey(unitA, countA, unitB, countB, settings) {
      return JSON.stringify({
        a: battleUnitSignature(unitA),
        b: battleUnitSignature(unitB),
        countA: intish(countA),
        countB: intish(countB),
        maxTurns: intish(settings.maxTurns, 60),
      });
    }
    function rememberBattleResult(cache, cacheKey, result) {
      cache.set(cacheKey, result);
      if (cache.size > MAX_BATTLE_CACHE_ENTRIES) cache.delete(cache.keys().next().value);
      return result;
    }
    function canActivelyAttack(u, count) {
      return intish(count) > 0 && intish(u.attacks, 1) > 0 && opportunity(u) > 0;
    }
    function battleBetweenUnits(unitA, countA, unitB, countB, settings, battleResultCache) {
      const startA = intish(countA);
      const startB = intish(countB);
      if (startA <= 0 && startB <= 0) return { scoreA: 0.5, scoreB: 0.5, aWin: 0, bWin: 0, draw: 1, unresolved: 0, turns: 0 };
      if (startA <= 0) return { scoreA: 0, scoreB: 1, aWin: 0, bWin: 1, draw: 0, unresolved: 0, turns: 0 };
      if (startB <= 0) return { scoreA: 1, scoreB: 0, aWin: 1, bWin: 0, draw: 0, unresolved: 0, turns: 0 };
      if (!canActivelyAttack(unitA, startA) && !canActivelyAttack(unitB, startB)) {
        return { scoreA: 0, scoreB: 0, aWin: 0, bWin: 0, draw: 0, unresolved: 1, turns: 0 };
      }

      const cacheKey = battleCacheKey(unitA, startA, unitB, startB, settings);
      if (battleResultCache.has(cacheKey)) return battleResultCache.get(cacheKey);

      const cache = new Map();
      let states = new Map([[`${startA}|${startB}|0|0`, 1]]);
      let aWin = 0, bWin = 0, draw = 0, turnsUsed = 0;
      const maxTurns = intish(settings.maxTurns, 60);

      for (let turn = 1; turn <= maxTurns; turn++) {
        const nextStates = new Map();
        turnsUsed = turn;

        for (const [stateKey, stateProb] of states.entries()) {
          const [aliveA, aliveB, cooldownA, cooldownB] = stateKey.split("|").map(Number);
          const aPackages = aliveA * Math.max(0, intish(unitA.attacks, 1));
          const bPackages = aliveB * Math.max(0, intish(unitB.attacks, 1));

          const aOptions = sideOptions(unitA, aPackages, defenseModifierForAttack(unitA, unitB), attackCapsForDefender(unitB, aliveB), cooldownA, cache);
          const bOptions = sideOptions(unitB, bPackages, defenseModifierForAttack(unitB, unitA), attackCapsForDefender(unitA, aliveA), cooldownB, cache);

          for (const ao of aOptions) {
            for (const bo of bOptions) {
              const optionProb = stateProb * ao.probability * bo.probability;
              if (optionProb <= 0) continue;
              for (const [aOutcomeKey, aOutcomeProb] of ao.distribution.entries()) {
                const [aHits, aCrits] = parseKey(aOutcomeKey);
                const bKilled = killsFromOutcome(unitB, aliveB, aHits, aCrits);
                const bRemaining = aliveB - bKilled;
                for (const [bOutcomeKey, bOutcomeProb] of bo.distribution.entries()) {
                  const [bHits, bCrits] = parseKey(bOutcomeKey);
                  const aKilled = killsFromOutcome(unitA, aliveA, bHits, bCrits);
                  const aRemaining = aliveA - aKilled;
                  const p = optionProb * aOutcomeProb * bOutcomeProb;
                  if (aRemaining <= 0 && bRemaining <= 0) draw += p;
                  else if (bRemaining <= 0) aWin += p;
                  else if (aRemaining <= 0) bWin += p;
                  else addToMap(nextStates, `${aRemaining}|${bRemaining}|${ao.nextCooldown}|${bo.nextCooldown}`, p);
                }
              }
            }
          }
        }

        const unresolved = [...nextStates.values()].reduce((a, b) => a + b, 0);
        states = nextStates;
        if (unresolved < EPSILON) break;
      }

      const unresolved = [...states.values()].reduce((a, b) => a + b, 0);
      return rememberBattleResult(battleResultCache, cacheKey, { scoreA: aWin + draw * 0.5, scoreB: bWin + draw * 0.5, aWin, bWin, draw, unresolved, turns: turnsUsed });
    }
    function countSearchStopRate(settings) {
      const stopAt = Number(settings.stopSearchAtWinRate);
      return clamp(Number.isFinite(stopAt) ? stopAt : 0.99, 0.5, 1);
    }
    function interpolateCurve(curve, target) {
      const targetWinRate = clamp01(Number(target));
      let floor = null, ceiling = null, interpolated = null;
      for (let i = 1; i < curve.length; i++) {
        if (curve[i - 1].winRate <= targetWinRate && curve[i].winRate >= targetWinRate) {
          floor = curve[i - 1];
          ceiling = curve[i];
          const denom = ceiling.winRate - floor.winRate;
          interpolated = denom === 0 ? ceiling.count : floor.count + (targetWinRate - floor.winRate) / denom;
          break;
        }
      }
      return { curve, floor, ceiling, interpolated };
    }
    function computeDuelCountCurve(attacker, defender, defenderCount, maxN, settings) {
      const maxCount = Math.max(1, intish(maxN, 1));
      const curve = [];
      const target = clamp01(Number(settings.targetWinRate));
      const stopAt = Math.max(target, countSearchStopRate(settings));
      const battleResultCache = new Map();
      let stoppedEarly = false;
      let stopReason = "";

      for (let n = 0; n <= maxCount; n++) {
        if (n % 2 === 0) self.postMessage({ type: "progress", current: n, max: maxCount, curve, phase: "before", stopAt });
        const r = battleBetweenUnits(attacker, n, defender, defenderCount, settings, battleResultCache);
        curve.push({ count: n, winRate: r.scoreA, aWin: r.aWin, bWin: r.bWin, draw: r.draw, unresolved: r.unresolved, turns: r.turns });

        if (n > 0 && r.scoreA >= stopAt) {
          stoppedEarly = n < maxCount;
          stopReason = `Stopped at count ${n} after reaching ${pct(r.scoreA)} win score`;
          self.postMessage({ type: "progress", current: n, max: maxCount, curve, phase: "stopped", stopAt, stopReason });
          break;
        }
      }

      const out = interpolateCurve(curve, settings.targetWinRate);
      out.stoppedEarly = stoppedEarly;
      out.stopReason = stopReason;
      return out;
    }

    self.onmessage = (event) => {
      const { id, payload } = event.data || {};
      try {
        const result = computeDuelCountCurve(payload.attacker, payload.defender, payload.defenderCount, payload.maxN, payload.settings);
        self.postMessage({ id, type: "done", result });
      } catch (err) {
        self.postMessage({ id, type: "error", message: err && err.message ? err.message : String(err) });
      }
    };
  }

  const WORKER_UNAVAILABLE = Symbol("worker-unavailable");
  const BATTLE_WORKER_SOURCE = `(${battleWorkerMain.toString()})();`;
  let battleWorkerDisabled = false;

  function createBattleWorker() {
    if (battleWorkerDisabled || typeof Worker === "undefined" || typeof Blob === "undefined" || typeof URL === "undefined") return null;
    try {
      const blob = new Blob([BATTLE_WORKER_SOURCE], { type: "application/javascript" });
      const url = URL.createObjectURL(blob);
      const worker = new Worker(url);
      worker._objectUrl = url;
      return worker;
    } catch {
      battleWorkerDisabled = true;
      return null;
    }
  }

  function workerSettings() {
    return {
      targetWinRate: state.settings.targetWinRate,
      stopSearchAtWinRate: state.settings.stopSearchAtWinRate,
      maxTurns: state.settings.maxTurns,
    };
  }

  async function computeDuelCountCurveWithWorker(attacker, defender, defenderCount, maxN, runKind, runId, onProgress) {
    const worker = createBattleWorker();
    if (!worker) return WORKER_UNAVAILABLE;

    return new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        if (activeWorkers[runKind]?.worker === worker) activeWorkers[runKind] = null;
        worker.terminate();
        if (worker._objectUrl) URL.revokeObjectURL(worker._objectUrl);
        resolve(value);
      };

      activeWorkers[runKind] = {
        worker,
        cancel: () => finish(null),
      };

      worker.onmessage = (event) => {
        const message = event.data || {};
        if (!isRunCurrent(runKind, runId)) {
          finish(null);
          return;
        }
        if (message.type === "progress") {
          if (onProgress) onProgress(message);
          return;
        }
        if (message.type === "done") {
          finish(message.result);
          return;
        }
        if (message.type === "error") {
          battleWorkerDisabled = true;
          finish(WORKER_UNAVAILABLE);
        }
      };
      worker.onerror = () => {
        battleWorkerDisabled = true;
        finish(WORKER_UNAVAILABLE);
      };
      worker.postMessage({
        id: `${runKind}-${runId}`,
        payload: {
          attacker,
          defender,
          defenderCount,
          maxN,
          settings: workerSettings(),
        },
      });
    });
  }

  async function computeDuelCountCurveIncremental(attacker, defender, defenderCount, maxN, runKind, runId, onProgress) {
    const workerResult = await computeDuelCountCurveWithWorker(attacker, defender, defenderCount, maxN, runKind, runId, onProgress);
    if (workerResult !== WORKER_UNAVAILABLE) return workerResult;
    return computeDuelCountCurveOnMain(attacker, defender, defenderCount, maxN, runKind, runId, onProgress);
  }

  async function computeDuelCountCurveOnMain(attacker, defender, defenderCount, maxN, runKind, runId, onProgress) {
    const maxCount = Math.max(1, intish(maxN, 1));
    const curve = [];
    const target = clamp01(Number(state.settings.targetWinRate));
    const stopAt = Math.max(target, countSearchStopRate());
    let stoppedEarly = false;
    let stopReason = "";
    let lastYield = performance.now();

    for (let n = 0; n <= maxCount; n++) {
      if (!isRunCurrent(runKind, runId)) return null;
      if (onProgress) onProgress({ current: n, max: maxCount, curve, phase: "before", stopAt });
      // Yield before each heavy battle so menu/button interactions can cancel the run
      // before the next count starts instead of waiting until the whole curve finishes.
      await yieldToBrowser();
      if (!isRunCurrent(runKind, runId)) return null;

      const r = battleBetweenUnits(attacker, n, defender, defenderCount);
      curve.push({ count: n, winRate: r.scoreA, aWin: r.aWin, bWin: r.bWin, draw: r.draw, unresolved: r.unresolved, turns: r.turns });

      // Once the curve is already effectively won, the remaining high-count tail is not useful.
      // This makes searches above 100 practical while keeping target interpolation intact.
      if (n > 0 && r.scoreA >= stopAt) {
        stoppedEarly = n < maxCount;
        stopReason = `Stopped at count ${n} after reaching ${pct(r.scoreA)} win score`;
        if (onProgress) onProgress({ current: n, max: maxCount, curve, phase: "stopped", stopAt, stopReason });
        break;
      }

      const now = performance.now();
      if (n % 2 === 0 || now - lastYield > 35) {
        if (onProgress) onProgress({ current: n, max: maxCount, curve, phase: "after", stopAt });
        await yieldToBrowser();
        lastYield = performance.now();
      }
    }
    const out = interpolateCurve(curve, state.settings.targetWinRate);
    out.stoppedEarly = stoppedEarly;
    out.stopReason = stopReason;
    return out;
  }

  async function computePistolCurveIncremental(selectedUnit, runKind, runId, onProgress) {
    const maxN = Math.max(1, intish(state.settings.maxPistolCount, 150));
    const pistol = makePistolUnit();
    return computeDuelCountCurveIncremental(pistol, selectedUnit, 1, maxN, runKind, runId, onProgress);
  }

  async function runBalance(runId = startRun("balance")) {
    const valued = getUnit(state.balanceValueId);
    const target = getUnit(state.balanceTargetId);
    const targetCount = Math.max(1, intish(state.balanceTargetCount, 1));
    const maxBalanceCount = Math.max(1, intish(state.settings.maxBalanceCount, 200));
    const warnings = riskWarnings(valued, maxBalanceCount, target, targetCount, true);

    const progress = (title, current, max, details = "") => {
      if (!isRunCurrent("balance", runId)) return;
      $("balanceWarnings").innerHTML = progressHtml(title, current, max, details, warnings);
    };

    $("balanceStats").innerHTML = [
      stat("Calculating", "…", "Point balancing is running incrementally"),
      stat("Search Limit", String(maxBalanceCount), "Max Balance Count"),
      stat("Auto-Stop", stopSearchLabel(), "Stops high-count tail"),
      stat("Target Stack", String(targetCount), target.name),
      stat("Status", "Working", "You can change a setting to cancel/restart"),
    ].join("");
    $("balanceTable").innerHTML = table([
      ["Current step", "Starting direct decimal-equivalent search"],
      ["Tip", "For very large battles, lower Max Battle Turns if it feels too slow."],
    ]);

    progress(`Step 1/4: ${valued.name}s needed to defeat ${targetCount} ${target.name}`, 0, maxBalanceCount);
    const directCurve = await computeDuelCountCurveIncremental(
      valued,
      target,
      targetCount,
      maxBalanceCount,
      "balance",
      runId,
      ({ current, max, curve }) => {
        progress(`Step 1/4: ${valued.name}s needed to defeat ${targetCount} ${target.name}`, current, max, curve.length ? `latest ${pct(curve[curve.length - 1].winRate)}` : "");
        if (curve.length > 1 && shouldRedrawProgressChart(current, max)) {
          drawChart($("balanceChart"), curve, { xLabel: `${valued.name} Count`, winLabel: `${valued.name} score`, winColor: "#059669", maxChartPoints: 160 });
        }
      }
    );
    if (!directCurve || !isRunCurrent("balance", runId)) return;
    drawChart($("balanceChart"), directCurve.curve, { xLabel: `${valued.name} Count`, winLabel: `${valued.name} score`, winColor: "#059669", maxChartPoints: 180 });

    progress(`Step 2/4: reverse check — ${target.name}s needed to defeat 1 ${valued.name}`, 0, maxBalanceCount);
    const reverseCurve = await computeDuelCountCurveIncremental(
      target,
      valued,
      1,
      maxBalanceCount,
      "balance",
      runId,
      ({ current, max, curve }) => {
        progress(`Step 2/4: reverse check — ${target.name}s needed to defeat 1 ${valued.name}`, current, max, curve.length ? `latest ${pct(curve[curve.length - 1].winRate)}` : "");
      }
    );
    if (!reverseCurve || !isRunCurrent("balance", runId)) return;

    progress(`Step 3/4: pistol value for ${valued.name}`, 0, state.settings.maxPistolCount);
    const valuedPistol = await computePistolCurveIncremental(
      valued,
      "balance",
      runId,
      ({ current, max, curve }) => progress(`Step 3/4: pistol value for ${valued.name}`, current, max, curve.length ? `latest ${pct(curve[curve.length - 1].winRate)}` : "")
    );
    if (!valuedPistol || !isRunCurrent("balance", runId)) return;

    progress(`Step 4/4: pistol value for ${target.name}`, 0, state.settings.maxPistolCount);
    const targetPistol = await computePistolCurveIncremental(
      target,
      "balance",
      runId,
      ({ current, max, curve }) => progress(`Step 4/4: pistol value for ${target.name}`, current, max, curve.length ? `latest ${pct(curve[curve.length - 1].winRate)}` : "")
    );
    if (!targetPistol || !isRunCurrent("balance", runId)) return;

    const valuedPistolValue = valuedPistol.interpolated;
    const targetPistolValue = targetPistol.interpolated;
    const pistolRatio = Number.isFinite(valuedPistolValue) && Number.isFinite(targetPistolValue) && targetPistolValue !== 0
      ? valuedPistolValue / targetPistolValue
      : null;
    const targetEquivalentByPistols = Number.isFinite(pistolRatio) ? pistolRatio : null;
    const points = finalPoints(valuedPistolValue, valued);

    const finalDirect = directCurve.curve[directCurve.curve.length - 1];
    $("balanceWarnings").innerHTML = completeHtml("Point balancing calculation finished", [
      `Direct search evaluated ${directCurve.curve.length} count values and ended at ${finalDirect ? pct(finalDirect.winRate) : "—"}.`,
      directCurve.stopReason || `Direct search reached Max Balance Count ${maxBalanceCount}.`,
      reverseCurve.stopReason || `Reverse search reached Max Balance Count ${maxBalanceCount}.`,
    ], warnings);
    $("balanceStats").innerHTML = [
      stat(`${valued.name}s to ${targetWinLabel()}`, directCurve.interpolated === null ? `>${maxBalanceCount}` : num(directCurve.interpolated), `To defeat ${targetCount} ${target.name}`),
      stat(`${valued.name} Pistol Value`, valuedPistolValue === null ? `>${state.settings.maxPistolCount}` : num(valuedPistolValue), "Pistols needed to defeat 1"),
      stat(`${target.name} Pistol Value`, targetPistolValue === null ? `>${state.settings.maxPistolCount}` : num(targetPistolValue), "Pistols needed to defeat 1"),
      stat("Pistol-Currency Ratio", Number.isFinite(pistolRatio) ? `${num(pistolRatio)}×` : "—", `${valued.name} value / ${target.name} value`),
    ].join("");

    $("balanceTable").innerHTML = table([
      [`Direct decimal equivalent: ${valued.name}s to defeat ${targetCount} ${target.name}`, directCurve.interpolated === null ? `>${maxBalanceCount}` : num(directCurve.interpolated)],
      [`Reverse direct equivalent: ${target.name}s to defeat 1 ${valued.name}`, reverseCurve.interpolated === null ? `>${maxBalanceCount}` : num(reverseCurve.interpolated)],
      [`${valued.name} relative value in pistol units`, valuedPistolValue === null ? `>${state.settings.maxPistolCount}` : num(valuedPistolValue)],
      [`${target.name} relative value in pistol units`, targetPistolValue === null ? `>${state.settings.maxPistolCount}` : num(targetPistolValue)],
      [`${valued.name} as ${target.name}-equivalents by pistol currency`, Number.isFinite(targetEquivalentByPistols) ? num(targetEquivalentByPistols) : "—"],
      [`${target.name} as ${valued.name}-equivalents by pistol currency`, Number.isFinite(targetEquivalentByPistols) && targetEquivalentByPistols !== 0 ? num(1 / targetEquivalentByPistols) : "—"],
      [`Suggested ${valued.name} points from pistol value`, points ? num(points.final, 1) : "—"],
      [`Suggested ${valued.name} rounded points`, points ? String(points.rounded) : "—"],
      ["Floor / Ceiling for direct comparison", directCurve.floor && directCurve.ceiling ? `${directCurve.floor.count} at ${pct(directCurve.floor.winRate)} → ${directCurve.ceiling.count} at ${pct(directCurve.ceiling.winRate)}` : "Not reached"],
      ["Counts evaluated for direct curve", `${directCurve.curve[0]?.count ?? 0}–${directCurve.curve[directCurve.curve.length - 1]?.count ?? 0}`],
      ["Direct search stop", directCurve.stopReason || `Searched to max count ${maxBalanceCount}`],
      ["Reverse search stop", reverseCurve.stopReason || `Searched to max count ${maxBalanceCount}`],
      [`${valued.name} pistol-value search stop`, valuedPistol.stopReason || `Searched to max count ${state.settings.maxPistolCount}`],
      [`${target.name} pistol-value search stop`, targetPistol.stopReason || `Searched to max count ${state.settings.maxPistolCount}`],
    ]);

    drawChart($("balanceChart"), directCurve.curve, { xLabel: `${valued.name} Count`, winLabel: `${valued.name} score`, winColor: "#059669", maxChartPoints: 180 });
  }

  function renderSelects() {
    const options = state.units.map((u) => `<option value="${escapeHtml(u.id)}">${escapeHtml(u.name)}</option>`).join("");
    ["selectedUnit", "duelAUnit", "duelBUnit", "balanceValueUnit", "balanceTargetUnit"].forEach((id) => { $(id).innerHTML = options; });
    $("selectedUnit").value = state.selectedUnitId;
    $("duelAUnit").value = state.duelAId;
    $("duelBUnit").value = state.duelBId;
    $("duelACount").value = state.duelACount;
    $("duelBCount").value = state.duelBCount;
    $("balanceValueUnit").value = state.balanceValueId;
    $("balanceTargetUnit").value = state.balanceTargetId;
    $("balanceTargetCount").value = state.balanceTargetCount;
    $("deleteUnit").disabled = !!getSelectedUnit().lockedPreset;
  }

  function renderEditor() {
    const u = getSelectedUnit();
    $("editor").innerHTML = [
      textField("name", "Unit Name", u.name),
      textField("unitType", "Unit Type", u.unitType),
      textField("role", "Role", u.role),
      textArea("notes", "Notes", u.notes, "wide"),
      numberField("attacks", "Attacks / Turn", u.attacks, 1, 0),
      numberField("opportunity", "Attack Opportunity", u.opportunity, 0.05, 0, 1),
      numberField("actionCost", "Action Cost", u.actionCost, 1, 1),
      numberField("hitOn", "Hit On+", u.hitOn, 1, 2, 7),
      numberField("critOn", "Crit On+", u.critOn, 1, 2, 7),
      selectField("outputType", "Output Type", u.outputType, ["Normal", "Roll/2 Hits", "Roll/3 Crits", "Fixed Hits", "Fixed Crits"]),
      numberField("outputDivisor", "Output Divisor / Fixed Amount", u.outputDivisor, 1, 1),
      checkField("cascadeOn6", "Cascade on Natural 6", u.cascadeOn6),
      numberField("durability", "Durability", u.durability, 1, 1),
      checkField("diesAny", "Dies to Any Hit/Crit", u.diesAny),
      numberField("armor", "Armor", u.armor, 1, 0, 1),
      numberField("helmet", "Helmet", u.helmet, 1, 0, 1),
      numberField("shield", "Shield", u.shield, 1, 0, 1),
      numberField("cover", "Cover", u.cover, 1, 0, 1),
      checkField("ignoreArmor", "Ignores Armor", u.ignoreArmor),
      checkField("ignoreHelmet", "Ignores Helmet", u.ignoreHelmet),
      checkField("ignoreShield", "Ignores Shield", u.ignoreShield),
      checkField("ignoreCover", "Ignores Cover", u.ignoreCover),
      numberField("situationalFrequency", "Situational Frequency", u.situationalFrequency, 0.05, 0, 1),
      numberField("situationalAdjustment", "Bonus in Pistol Units", u.situationalAdjustment, 0.1),
    ].join("");

    $("editor").querySelectorAll("input, textarea, select").forEach((el) => {
      el.addEventListener("input", () => {
        const field = el.dataset.field;
        let value;
        if (el.type === "checkbox") value = el.checked;
        else if (el.type === "number") value = Number(el.value);
        else value = el.value;
        updateUnit(state.selectedUnitId, { [field]: value });
      });
    });
  }

  function renderSettings() {
    const s = state.settings;
    $("settingsEditor").innerHTML = [
      settingField("pistolHitOn", "Pistol Hit On+", s.pistolHitOn, 1, 2, 7),
      settingField("pistolCritOn", "Pistol Crit On+", s.pistolCritOn, 1, 2, 7),
      settingField("pistolAttacks", "Pistol Attacks", s.pistolAttacks, 1, 1),
      settingField("pistolOpportunity", "Pistol Opportunity", s.pistolOpportunity, 0.05, 0, 1),
      settingField("pistolActionCost", "Pistol Action Cost", s.pistolActionCost, 1, 1),
      settingField("targetWinRate", "Target Win Rate", s.targetWinRate, 0.05, 0, 1),
      settingField("pointsPerPistol", "Points / Pistol Unit", s.pointsPerPistol, 1, 1),
      settingField("maxPistolCount", "Max Pistol Count", s.maxPistolCount, 1, 1),
      settingField("maxDuelCount", "Max Duel Count", s.maxDuelCount, 1, 1),
      settingField("maxBalanceCount", "Max Balance Count", s.maxBalanceCount, 1, 1),
      settingField("stopSearchAtWinRate", "Stop Count Search At Win Rate", s.stopSearchAtWinRate, 0.01, 0.5, 1),
      settingField("maxTurns", "Max Battle Turns", s.maxTurns, 1, 5),
    ].join("");
    $("settingsEditor").querySelectorAll("input").forEach((el) => {
      el.addEventListener("input", () => {
        state.settings[el.dataset.field] = Number(el.value);
        saveState();
        scheduleAllRuns();
      });
    });
  }

  function textField(field, label, value, cls = "") {
    return `<label class="field ${cls}"><span>${escapeHtml(label)}</span><input data-field="${field}" value="${escapeAttr(value)}" /></label>`;
  }
  function textArea(field, label, value, cls = "") {
    return `<label class="field ${cls}"><span>${escapeHtml(label)}</span><textarea data-field="${field}">${escapeHtml(value)}</textarea></label>`;
  }
  function numberField(field, label, value, step = 1, min = null, max = null, cls = "") {
    return `<label class="field ${cls}"><span>${escapeHtml(label)}</span><input type="number" data-field="${field}" value="${escapeAttr(value)}" step="${step}" ${min === null ? "" : `min="${min}"`} ${max === null ? "" : `max="${max}"`} /></label>`;
  }
  function settingField(field, label, value, step = 1, min = null, max = null) {
    return `<label class="field"><span>${escapeHtml(label)}</span><input type="number" data-field="${field}" value="${escapeAttr(value)}" step="${step}" ${min === null ? "" : `min="${min}"`} ${max === null ? "" : `max="${max}"`} /></label>`;
  }
  function selectField(field, label, value, options) {
    return `<label class="field"><span>${escapeHtml(label)}</span><select data-field="${field}">${options.map((o) => `<option ${o === value ? "selected" : ""}>${escapeHtml(o)}</option>`).join("")}</select></label>`;
  }
  function checkField(field, label, value) {
    return `<label class="checkLine"><input type="checkbox" data-field="${field}" ${value ? "checked" : ""} /><span>${escapeHtml(label)}</span></label>`;
  }

  function renderAll() {
    renderSelects();
    renderEditor();
    renderSettings();
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  }
  function escapeAttr(value) { return escapeHtml(value).replace(/'/g, "&#39;"); }

  function downloadText(filename, text) {
    const blob = new Blob([text], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }


  const autoTimers = { value: null, duel: null, balance: null };
  const activeRuns = { value: 0, duel: 0, balance: 0 };
  const activeWorkers = { value: null, duel: null, balance: null };
  const runLabels = { value: "Pistol value", duel: "Duel", balance: "Point balancing" };

  function setCalculationStatus(message, mode = "idle") {
    const el = $("calculationStatus");
    if (!el) return;
    el.textContent = message;
    el.className = `calcStatus ${mode}`;
  }

  function interruptRuns(reason = "Calculation interrupted", showMessage = true) {
    Object.keys(autoTimers).forEach((kind) => {
      clearTimeout(autoTimers[kind]);
      autoTimers[kind] = null;
    });
    Object.keys(activeRuns).forEach((kind) => {
      activeRuns[kind] = (activeRuns[kind] || 0) + 1;
    });
    Object.keys(activeWorkers).forEach((kind) => {
      if (activeWorkers[kind]) {
        activeWorkers[kind].cancel();
        activeWorkers[kind] = null;
      }
    });
    if (showMessage) {
      setCalculationStatus(reason, "stopped");
      ["valueWarnings", "duelWarnings", "balanceWarnings"].forEach((id) => {
        const el = $(id);
        if (el && el.closest(".tabPage.active")) {
          el.innerHTML = `<div class="warning interrupted">${escapeHtml(reason)}</div>`;
        }
      });
    }
  }

  function startRun(kind) {
    activeRuns[kind] = (activeRuns[kind] || 0) + 1;
    return activeRuns[kind];
  }

  function isRunCurrent(kind, runId) {
    return activeRuns[kind] === runId;
  }

  function kindFromWarningId(warningId) {
    if (warningId && warningId.startsWith("duel")) return "duel";
    if (warningId && warningId.startsWith("balance")) return "balance";
    return "value";
  }

  function scheduleRun(kind, fn, warningId, delay = 250) {
    clearTimeout(autoTimers[kind]);
    const runId = startRun(kind);
    setCalculationStatus(`Queued ${runLabels[kind] || kind} calculation…`, "running");
    if ($(warningId)) $(warningId).innerHTML = `<div class="warning">Auto-updating… interact with a menu/button or press Stop Calculation to interrupt.</div>`;
    autoTimers[kind] = setTimeout(() => {
      setCalculationStatus(`Running ${runLabels[kind] || kind} calculation…`, "running");
      Promise.resolve(fn(runId)).then(() => {
        if (isRunCurrent(kind, runId)) setCalculationStatus(`${runLabels[kind] || kind} calculation finished.`, "done");
      }).catch((err) => {
        if ($(warningId) && isRunCurrent(kind, runId)) $(warningId).innerHTML = `<div class="warning">Calculation failed: ${escapeHtml(err.message)}</div>`;
        if (isRunCurrent(kind, runId)) setCalculationStatus(`Calculation failed: ${err.message}`, "stopped");
      });
    }, delay);
  }

  function scheduleValueRun() { scheduleRun("value", runValuation, "valueWarnings"); }
  function scheduleDuelRun() { scheduleRun("duel", runDuel, "duelWarnings"); }
  function scheduleBalanceRun() { scheduleRun("balance", runBalance, "balanceWarnings"); }
  function activeTabName() {
    const active = document.querySelector(".tab.active");
    return active ? active.dataset.tab : "value";
  }

  function scheduleTabRun(tabName = activeTabName()) {
    if (tabName === "value") scheduleValueRun();
    else if (tabName === "duel") scheduleDuelRun();
    else if (tabName === "balance") scheduleBalanceRun();
  }

  function runTabNow(tabName = activeTabName()) {
    const kind = tabName === "duel" ? "duel" : tabName === "balance" ? "balance" : "value";
    const runId = startRun(kind);
    if (tabName === "value") runValuation(runId);
    else if (tabName === "duel") runDuel(runId);
    else if (tabName === "balance") runBalance(runId);
  }

  function scheduleAllRuns() {
    scheduleTabRun();
  }

  function bindEvents() {
    const interruptSelector = "button, select, input, textarea, label.fileButton, .tab";
    document.addEventListener("pointerdown", (e) => {
      if (e.target.closest && e.target.closest(interruptSelector)) {
        if (e.target.id === "stopCalculations") return;
        interruptRuns("Interaction detected — previous calculation canceled.", false);
      }
    }, true);
    document.addEventListener("keydown", (e) => {
      if (e.target.closest && e.target.closest("input, textarea, select")) {
        interruptRuns("Input detected — previous calculation canceled.", false);
      }
    }, true);

    $("stopCalculations").addEventListener("click", () => {
      interruptRuns("Calculation stopped by user.", true);
    });

    document.querySelectorAll(".tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
        document.querySelectorAll(".tabPage").forEach((p) => p.classList.remove("active"));
        btn.classList.add("active");
        $(`tab-${btn.dataset.tab}`).classList.add("active");
        scheduleTabRun(btn.dataset.tab);
      });
    });

    $("selectedUnit").addEventListener("change", (e) => { state.selectedUnitId = e.target.value; saveState(); renderAll(); scheduleValueRun(); });
    $("duelAUnit").addEventListener("change", (e) => { state.duelAId = e.target.value; saveState(); renderAll(); scheduleDuelRun(); });
    $("duelBUnit").addEventListener("change", (e) => { state.duelBId = e.target.value; saveState(); renderAll(); scheduleDuelRun(); });
    $("duelACount").addEventListener("input", (e) => { state.duelACount = Number(e.target.value); saveState(); scheduleDuelRun(); });
    $("duelBCount").addEventListener("input", (e) => { state.duelBCount = Number(e.target.value); saveState(); scheduleDuelRun(); });
    $("balanceValueUnit").addEventListener("change", (e) => { state.balanceValueId = e.target.value; saveState(); renderAll(); scheduleBalanceRun(); });
    $("balanceTargetUnit").addEventListener("change", (e) => { state.balanceTargetId = e.target.value; saveState(); renderAll(); scheduleBalanceRun(); });
    $("balanceTargetCount").addEventListener("input", (e) => { state.balanceTargetCount = Number(e.target.value); saveState(); scheduleBalanceRun(); });

    $("newUnit").addEventListener("click", () => {
      const id = `custom-${Date.now()}`;
      const number = state.units.filter((u) => !u.lockedPreset).length + 1;
      const custom = { ...clone(blankUnit), id, name: `Custom Unit ${number}` };
      state.units.push(custom);
      state.selectedUnitId = id;
      saveState(); renderAll(); scheduleAllRuns();
    });

    $("duplicateUnit").addEventListener("click", () => {
      const current = getSelectedUnit();
      const id = `custom-${Date.now()}`;
      state.units.push({ ...clone(current), id, name: `${current.name} Copy`, lockedPreset: false });
      state.selectedUnitId = id;
      saveState(); renderAll(); scheduleAllRuns();
    });

    $("deleteUnit").addEventListener("click", () => {
      const current = getSelectedUnit();
      if (current.lockedPreset) return;
      const fallback = "pistol";
      state.units = state.units.filter((u) => u.id !== current.id);
      state.selectedUnitId = fallback;
      if (state.duelAId === current.id) state.duelAId = fallback;
      if (state.duelBId === current.id) state.duelBId = fallback;
      if (state.balanceValueId === current.id) state.balanceValueId = fallback;
      if (state.balanceTargetId === current.id) state.balanceTargetId = fallback;
      saveState(); renderAll(); scheduleAllRuns();
    });

    $("resetPresets").addEventListener("click", () => {
      const custom = state.units.filter((u) => !u.lockedPreset);
      state.units = [...presetUnits.map(clone), ...custom];
      saveState(); renderAll(); scheduleAllRuns();
    });

    $("editA").addEventListener("click", () => { state.selectedUnitId = state.duelAId; saveState(); renderAll(); document.querySelector('[data-tab="roster"]').click(); });
    $("editB").addEventListener("click", () => { state.selectedUnitId = state.duelBId; saveState(); renderAll(); document.querySelector('[data-tab="roster"]').click(); });
    $("editBalanceValue").addEventListener("click", () => { state.selectedUnitId = state.balanceValueId; saveState(); renderAll(); document.querySelector('[data-tab="roster"]').click(); });
    $("editBalanceTarget").addEventListener("click", () => { state.selectedUnitId = state.balanceTargetId; saveState(); renderAll(); document.querySelector('[data-tab="roster"]').click(); });
    $("runValue").addEventListener("click", safeRun(runValuation, "valueWarnings"));
    $("runDuel").addEventListener("click", safeRun(runDuel, "duelWarnings"));
    $("runBalance").addEventListener("click", safeRun(runBalance, "balanceWarnings"));

    $("exportJson").addEventListener("click", () => {
      downloadText("recursive-combat-units.json", JSON.stringify({ units: state.units, settings: state.settings }, null, 2));
    });

    $("importJson").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!Array.isArray(parsed.units)) throw new Error("No units array found.");
        state.units = parsed.units;
        state.settings = { ...defaultSettings, ...(parsed.settings || state.settings) };
        state.selectedUnitId = state.units[0]?.id || "pistol";
        state.duelAId = state.units[0]?.id || "pistol";
        state.duelBId = state.units[1]?.id || state.duelAId;
        state.balanceValueId = state.duelAId;
        state.balanceTargetId = state.duelBId;
        state.balanceTargetCount = 1;
        saveState(); renderAll(); scheduleAllRuns();
      } catch (err) {
        alert(`Import failed: ${err.message}`);
      } finally {
        e.target.value = "";
      }
    });
  }

  function safeRun(fn, warningId) {
    return () => {
      const kind = kindFromWarningId(warningId);
      const runId = startRun(kind);
      try {
        setCalculationStatus(`Running ${runLabels[kind] || kind} calculation…`, "running");
        $(warningId).innerHTML = `<div class="warning">Calculating… interact with a menu/button or press Stop Calculation to interrupt.</div>`;
        setTimeout(() => {
          Promise.resolve(fn(runId)).then(() => {
            if (isRunCurrent(kind, runId)) setCalculationStatus(`${runLabels[kind] || kind} calculation finished.`, "done");
          }).catch((err) => {
            if ($(warningId) && isRunCurrent(kind, runId)) $(warningId).innerHTML = `<div class="warning">Calculation failed: ${escapeHtml(err.message)}</div>`;
            if (isRunCurrent(kind, runId)) setCalculationStatus(`Calculation failed: ${err.message}`, "stopped");
          });
        }, 20);
      } catch (err) {
        $(warningId).innerHTML = `<div class="warning">Calculation failed: ${escapeHtml(err.message)}</div>`;
        setCalculationStatus(`Calculation failed: ${err.message}`, "stopped");
      }
    };
  }

  bindEvents();
  renderAll();
  setCalculationStatus("Ready.", "idle");
  runTabNow("value");
})();
