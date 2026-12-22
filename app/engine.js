/* PrecificaCMV — motor de custo e preço (puro, sem DOM).
   Funciona no navegador (window.PrecificaEngine) e no Node (module.exports),
   para a mesma conta rodar no app e no teste de aceitação.

   Regras (validadas na calculadora e no app Fase 1):
   - Ingrediente: custo real por unidade = preço de compra / (tamanho da embalagem x rendimento).
     Ex.: compra a R$ 24,90 o pacote de 1000 g com rendimento de 70% -> o grama útil custa 24,90 / 700.
   - Ficha (preparo ou prato): custo do lote = soma dos itens. Item pode ser ingrediente
     ou outro preparo (sub-receita), e editar a base recalcula tudo em cascata.
   - Custo certo do prato = porção + embalagem + mão de obra/operação.
   - Preço pela margem  = custo certo / (1 - margem - imposto - taxas)   [imposto por dentro]
   - Preço pelo CMV     = porção / CMV alvo                              [CMV = custo da porção / preço]
   - Preço sugerido     = o MAIOR dos dois.
   - Decomposição do sugerido: custo certo + imposto + taxas + margem, somando exato ao centavo
     (imposto e taxas arredondados, margem é o resíduo).
*/
(function (global) {
  'use strict';

  // Unidades: dimensão e fator para a unidade base (g, ml, un).
  var UNITS = {
    g:  { dim: 'massa',   base: 1 },
    kg: { dim: 'massa',   base: 1000 },
    ml: { dim: 'volume',  base: 1 },
    L:  { dim: 'volume',  base: 1000 },
    un: { dim: 'unidade', base: 1 }
  };

  function round2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }

  function toBase(qty, unit) {
    var u = UNITS[unit];
    if (!u) throw new Error('Unidade desconhecida: ' + unit);
    return qty * u.base;
  }
  function dimOf(unit) {
    var u = UNITS[unit];
    if (!u) throw new Error('Unidade desconhecida: ' + unit);
    return u.dim;
  }

  // Custo real de 1 unidade base (g, ml ou un) do ingrediente.
  function ingredientUnitCost(ing) {
    var sizeBase = toBase(ing.packageSize, ing.packageUnit);
    var yieldFactor = (ing.yieldPct || 100) / 100;
    if (sizeBase <= 0 || yieldFactor <= 0) return 0;
    return ing.purchasePrice / (sizeBase * yieldFactor);
  }

  function indexById(list) {
    var map = {};
    (list || []).forEach(function (x) { map[x.id] = x; });
    return map;
  }

  // Custo do lote inteiro de uma ficha, com cascata de sub-receitas.
  // state: { ingredients: [...], recipes: [...] }
  function recipeBatchCost(state, recipe, stack) {
    stack = stack || [];
    if (stack.indexOf(recipe.id) >= 0) {
      throw new Error('Ciclo de sub-receita em "' + recipe.name + '"');
    }
    var nextStack = stack.concat([recipe.id]);
    var ingById = indexById(state.ingredients);
    var recById = indexById(state.recipes);
    var total = 0;
    (recipe.items || []).forEach(function (item) {
      if (item.ingredientId != null) {
        var ing = ingById[item.ingredientId];
        if (!ing) return;
        total += toBase(item.quantity, item.unit) * ingredientUnitCost(ing);
      } else if (item.subRecipeId != null) {
        var sub = recById[item.subRecipeId];
        if (!sub) return;
        total += toBase(item.quantity, item.unit) * recipeUnitCost(state, sub, nextStack);
      }
    });
    return total;
  }

  // Custo de 1 unidade base do rendimento de uma ficha (g, ml, un ou porção).
  function recipeUnitCost(state, recipe, stack) {
    var yieldBase = recipe.type === 'PRATO'
      ? recipe.yieldAmount
      : toBase(recipe.yieldAmount, recipe.yieldUnit);
    if (!yieldBase || yieldBase <= 0) return 0;
    return recipeBatchCost(state, recipe, stack) / yieldBase;
  }

  // Custo da porção de um prato (o "custo da ficha" por porção servida).
  function portionCost(state, dish) {
    if (!dish.yieldAmount || dish.yieldAmount <= 0) return 0;
    return recipeBatchCost(state, dish) / dish.yieldAmount;
  }

  // Alíquota de imposto do prato conforme o cenário das Regras e a categoria do prato.
  function taxPctFor(settings, dish) {
    if (settings.taxScenario === 'manual') return settings.manualTaxPct || 0;
    if (settings.taxScenario === '2027') {
      return dish.taxCategory === 'revenda' ? settings.tax2027RevendaPct : settings.tax2027PreparoPct;
    }
    // 'pleno'
    return dish.taxCategory === 'revenda' ? settings.taxFullRevendaPct : settings.taxFullPreparoPct;
  }

  // Conta completa de um prato. Retorna valores crus e arredondados para exibição.
  function priceDish(state, dish) {
    var settings = state.settings;
    var porcao = portionCost(state, dish);
    var custoCerto = porcao + (dish.packagingPerPortion || 0) + (dish.laborPerPortion || 0);
    var taxPct = taxPctFor(settings, dish);
    var feesPct = dish.feesPct || 0;
    var marginPct = dish.marginPct || 0;
    var targetPct = dish.targetFoodCostPct || 28;

    var denom = 1 - marginPct / 100 - taxPct / 100 - feesPct / 100;
    var priceByMargin = denom > 0 ? custoCerto / denom : null;
    var priceByCmv = targetPct > 0 ? porcao / (targetPct / 100) : null;

    var suggested = null;
    if (priceByMargin != null && priceByCmv != null) suggested = Math.max(priceByMargin, priceByCmv);
    else suggested = priceByMargin != null ? priceByMargin : priceByCmv;

    var out = {
      porcao: porcao,
      custoCerto: custoCerto,
      taxPct: taxPct,
      feesPct: feesPct,
      priceByMargin: priceByMargin,
      priceByCmv: priceByCmv,
      suggested: suggested,
      suggestedRounded: suggested == null ? null : round2(suggested),
      cmvAtSuggested: null,
      decomposition: null,
      channels: [],
      current: null
    };
    if (suggested != null) {
      var s = round2(suggested);
      out.cmvAtSuggested = s > 0 ? (porcao / s) * 100 : null;
      var taxVal = round2(s * taxPct / 100);
      var feesVal = round2(s * feesPct / 100);
      var marginVal = round2(s - round2(custoCerto) - taxVal - feesVal);
      out.decomposition = {
        custo: round2(custoCerto), imposto: taxVal, taxas: feesVal, margem: marginVal,
        total: round2(round2(custoCerto) + taxVal + feesVal + marginVal)
      };
      // Preço por canal: comissão embutida, para o sugerido líquido se manter.
      (settings.channels || []).forEach(function (ch) {
        var c = ch.commissionPct || 0;
        out.channels.push({
          id: ch.id, name: ch.name, commissionPct: c,
          price: c < 100 ? round2(s / (1 - c / 100)) : null
        });
      });
    }
    // Diagnóstico do preço atual, se houver.
    if (dish.currentPrice && dish.currentPrice > 0 && suggested != null) {
      var p = dish.currentPrice;
      var taxNow = round2(p * taxPct / 100);
      var feesNow = round2(p * feesPct / 100);
      var sobraNow = round2(p - round2(custoCerto) - taxNow - feesNow);
      var sobraSug = out.decomposition ? out.decomposition.margem : null;
      out.current = {
        price: p,
        cmv: (porcao / p) * 100,
        sobra: sobraNow,
        perdaPorPrato: sobraSug == null ? null : round2(sobraSug - sobraNow)
      };
    }
    return out;
  }

  var api = {
    UNITS: UNITS, round2: round2, toBase: toBase, dimOf: dimOf,
    ingredientUnitCost: ingredientUnitCost,
    recipeBatchCost: recipeBatchCost, recipeUnitCost: recipeUnitCost,
    portionCost: portionCost, taxPctFor: taxPctFor, priceDish: priceDish
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PrecificaEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
