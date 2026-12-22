/* PrecificaCMV, versão avulsa (web estática).
   Dados no navegador (localStorage): cada aparelho tem a sua base.
   O motor de cálculo vive em engine.js (PrecificaEngine).
*/
(function () {
  'use strict';
  var E = window.PrecificaEngine;
  var KEY = 'precificacmv.web.v1';
  var view = document.getElementById('view');

  /* ---------------- estado e semente ---------------- */
  function seed() {
    var ingredients = [
      { id: 'ing-frango', name: 'Frango', purchasePrice: 24.9, packageSize: 1000, packageUnit: 'g', yieldPct: 100 },
      { id: 'ing-arroz', name: 'Arroz', purchasePrice: 25, packageSize: 5000, packageUnit: 'g', yieldPct: 100 },
      { id: 'ing-feijao', name: 'Feijão', purchasePrice: 9, packageSize: 1000, packageUnit: 'g', yieldPct: 100 },
      { id: 'ing-oleo', name: 'Óleo', purchasePrice: 7.2, packageSize: 900, packageUnit: 'ml', yieldPct: 100 },
      { id: 'ing-batata', name: 'Batata', purchasePrice: 6, packageSize: 1000, packageUnit: 'g', yieldPct: 100 },
      { id: 'ing-cenoura', name: 'Cenoura', purchasePrice: 5, packageSize: 1000, packageUnit: 'g', yieldPct: 100 },
      { id: 'ing-cebola', name: 'Cebola', purchasePrice: 6, packageSize: 1000, packageUnit: 'g', yieldPct: 100 },
      { id: 'ing-alho', name: 'Alho', purchasePrice: 3.6, packageSize: 100, packageUnit: 'g', yieldPct: 100 },
      { id: 'ing-tomate', name: 'Tomate', purchasePrice: 8.5, packageSize: 1000, packageUnit: 'g', yieldPct: 100 },
      { id: 'ing-sal', name: 'Sal', purchasePrice: 2.5, packageSize: 1000, packageUnit: 'g', yieldPct: 100 },
      { id: 'ing-limao', name: 'Limão', purchasePrice: 7, packageSize: 1000, packageUnit: 'g', yieldPct: 100 }
    ];
    var dish = {
      id: 'prato-exemplo', type: 'PRATO', name: 'Prato executivo de frango', example: true,
      yieldAmount: 10,
      items: [
        { ingredientId: 'ing-frango', quantity: 2000, unit: 'g' },
        { ingredientId: 'ing-arroz', quantity: 800, unit: 'g' },
        { ingredientId: 'ing-feijao', quantity: 800, unit: 'g' },
        { ingredientId: 'ing-oleo', quantity: 400, unit: 'ml' },
        { ingredientId: 'ing-batata', quantity: 1500, unit: 'g' },
        { ingredientId: 'ing-cenoura', quantity: 800, unit: 'g' },
        { ingredientId: 'ing-cebola', quantity: 500, unit: 'g' },
        { ingredientId: 'ing-alho', quantity: 100, unit: 'g' },
        { ingredientId: 'ing-tomate', quantity: 1000, unit: 'g' },
        { ingredientId: 'ing-sal', quantity: 100, unit: 'g' },
        { ingredientId: 'ing-limao', quantity: 250, unit: 'g' }
      ],
      packagingPerPortion: 1.5, laborPerPortion: 3.5,
      marginPct: 35, targetFoodCostPct: 28, feesPct: 4,
      taxCategory: 'preparo', currentPrice: 27.9
    };
    return {
      settings: {
        taxScenario: 'pleno',
        tax2027PreparoPct: 6.24, tax2027RevendaPct: 10.4,
        taxFullPreparoPct: 15.9, taxFullRevendaPct: 26.5,
        manualTaxPct: 0,
        channels: [
          { id: 'salao', name: 'Salão', commissionPct: 0 },
          { id: 'proprio', name: 'Delivery próprio', commissionPct: 10 },
          { id: 'app', name: 'Aplicativo', commissionPct: 27 }
        ]
      },
      ingredients: ingredients,
      recipes: [dish]
    };
  }

  var state;
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      state = raw ? JSON.parse(raw) : seed();
    } catch (err) { state = seed(); }
    if (!state.settings || !state.ingredients || !state.recipes) state = seed();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (err) {} }
  load();

  /* ---------------- utilitários ---------------- */
  var seq = 0;
  function uid(prefix) { seq++; return prefix + '-' + Date.now().toString(36) + seq; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function parseNum(v) {
    if (typeof v === 'number') return v;
    var s = String(v || '').trim().replace(/\s/g, '');
    if (!s) return 0;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    var n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  }
  function numStr(n) {
    if (n == null || n === '') return '';
    return String(n).replace('.', ',');
  }
  function fmtBRL(n) {
    if (n == null || isNaN(n)) return 'R$ 0,00';
    return 'R$ ' + Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtPct(n, casas) {
    if (n == null || isNaN(n)) return '0%';
    return Number(n).toFixed(casas == null ? 1 : casas).replace('.', ',') + '%';
  }
  function fmtCustoUnit(n, unit) {
    var dec = n > 0 && n < 0.1 ? 4 : 2;
    return 'R$ ' + Number(n).toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + '/' + unit;
  }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function recipeById(id) { return byId(state.recipes, id); }
  function ingredientById(id) { return byId(state.ingredients, id); }

  // Uma ficha usa (direto ou em cascata) outra ficha?
  function usesRecipe(recipeId, targetId, seen) {
    var r = recipeById(recipeId);
    if (!r) return false;
    seen = seen || {};
    if (seen[recipeId]) return false;
    seen[recipeId] = true;
    return (r.items || []).some(function (it) {
      if (it.subRecipeId === targetId) return true;
      if (it.subRecipeId) return usesRecipe(it.subRecipeId, targetId, seen);
      return false;
    });
  }
  function usedByRecipes(id) {
    return state.recipes.filter(function (r) {
      return (r.items || []).some(function (it) { return it.subRecipeId === id; });
    });
  }
  function ingredientUsedBy(ingId) {
    return state.recipes.filter(function (r) {
      return (r.items || []).some(function (it) { return it.ingredientId === ingId; });
    });
  }
  function batchCostSafe(recipe) {
    try { return E.recipeBatchCost(state, recipe); } catch (err) { return 0; }
  }
  function itemCost(item) {
    try {
      if (item.ingredientId) {
        var ing = ingredientById(item.ingredientId);
        return ing ? E.toBase(item.quantity, item.unit) * E.ingredientUnitCost(ing) : 0;
      }
      var sub = recipeById(item.subRecipeId);
      return sub ? E.toBase(item.quantity, item.unit) * E.recipeUnitCost(state, sub) : 0;
    } catch (err) { return 0; }
  }
  function itemName(item) {
    if (item.ingredientId) { var i = ingredientById(item.ingredientId); return i ? i.name : '(ingrediente removido)'; }
    var s = recipeById(item.subRecipeId);
    return s ? s.name + ' (preparo)' : '(preparo removido)';
  }
  function itemDim(item) {
    if (item.ingredientId) { var i = ingredientById(item.ingredientId); return i ? E.dimOf(i.packageUnit) : 'massa'; }
    var s = recipeById(item.subRecipeId);
    if (!s) return 'massa';
    return s.type === 'PRATO' ? 'unidade' : E.dimOf(s.yieldUnit || 'g');
  }
  function unitsForDim(dim) {
    return Object.keys(E.UNITS).filter(function (u) { return E.UNITS[u].dim === dim; });
  }

  /* ---------------- rotas ---------------- */
  function route() {
    var h = (location.hash || '#/pratos').replace(/^#\/?/, '');
    var parts = h.split('/');
    return { name: parts[0] || 'pratos', id: parts[1] || null };
  }
  function markNav(name) {
    var key = name === 'prato' ? 'pratos' : (name === 'ingrediente' ? 'ingredientes' : name);
    document.querySelectorAll('[data-nav]').forEach(function (a) {
      a.classList.toggle('ativo', a.getAttribute('data-nav') === key);
    });
  }
  function render() {
    var r = route();
    markNav(r.name);
    if (r.name === 'pratos') renderPratos();
    else if (r.name === 'prato' && r.id) renderFicha(r.id);
    else if (r.name === 'ingredientes') renderIngredientes();
    else if (r.name === 'ingrediente') renderIngrediente(r.id);
    else if (r.name === 'regras') renderRegras();
    else renderPratos();
    window.scrollTo(0, 0);
  }

  /* ---------------- tela: lista de pratos e preparos ---------------- */
  function renderPratos() {
    var cards = state.recipes.map(function (rec) {
      var isDish = rec.type === 'PRATO';
      var nums = '';
      if (isDish) {
        var res = null;
        try { res = E.priceDish(state, rec); } catch (err) {}
        if (res && res.suggestedRounded != null && (rec.items || []).length) {
          nums = '<div class="numeros">' +
            '<div class="numero"><span>Custo certo</span><b>' + fmtBRL(res.custoCerto) + '</b></div>' +
            '<div class="numero"><span>CMV no sugerido</span><b>' + fmtPct(res.cmvAtSuggested) + '</b></div>' +
            '<div class="numero"><span>Preço sugerido</span><b>' + fmtBRL(res.suggestedRounded) + '</b></div>' +
            '</div>';
        } else {
          nums = '<p class="meta">Monte a ficha para ver o custo e o preço sugerido.</p>';
        }
      } else {
        var unit = 0;
        try { unit = E.recipeUnitCost(state, rec); } catch (err) {}
        nums = '<div class="numeros"><div class="numero"><span>Custo por ' + esc(rec.yieldUnit || 'g') + '</span><b>' +
          fmtCustoUnit(unit, rec.yieldUnit || 'g') + '</b></div></div>';
      }
      var selos = (isDish ? '' : '<span class="selo preparo">Preparo</span>') +
        (rec.example ? '<span class="selo">Exemplo</span>' : '');
      var meta = isDish
        ? (rec.items || []).length + ' itens na ficha, rende ' + numStr(rec.yieldAmount) + ' porções'
        : (rec.items || []).length + ' itens, rende ' + numStr(rec.yieldAmount) + ' ' + esc(rec.yieldUnit || 'g');
      return '<a class="item-lista" href="#/prato/' + rec.id + '">' +
        '<div class="nome">' + esc(rec.name) + selos + '</div>' +
        '<div class="meta">' + meta + '</div>' + nums + '</a>';
    }).join('');
    view.innerHTML =
      '<div class="cabecalho-pagina"><div><h1>Pratos e preparos</h1>' +
      '<p class="ajuda">A ficha técnica monta o custo, e o preço nasce dela. Preparos são sub-receitas, como um molho, que entram em vários pratos e recalculam tudo quando o preço de um ingrediente muda.</p></div>' +
      '<div class="acoes"><button class="btn claro" id="btn-preparo">+ Novo preparo</button>' +
      '<button class="btn dourado" id="btn-prato">+ Novo prato</button></div></div>' +
      (state.recipes.length ? '<div class="lista">' + cards + '</div>'
        : '<div class="vazio">Nenhum prato ainda. Crie o primeiro pelo botão acima.</div>');
    document.getElementById('btn-prato').onclick = function () {
      var rec = {
        id: uid('prato'), type: 'PRATO', name: 'Novo prato', yieldAmount: 1, items: [],
        packagingPerPortion: 0, laborPerPortion: 0, marginPct: 35,
        targetFoodCostPct: 28, feesPct: 0, taxCategory: 'preparo', currentPrice: null
      };
      state.recipes.push(rec); save();
      location.hash = '#/prato/' + rec.id;
    };
    document.getElementById('btn-preparo').onclick = function () {
      var rec = { id: uid('preparo'), type: 'PREPARO', name: 'Novo preparo', yieldAmount: 1000, yieldUnit: 'g', items: [] };
      state.recipes.push(rec); save();
      location.hash = '#/prato/' + rec.id;
    };
  }

  /* ---------------- tela: ficha (prato ou preparo) ---------------- */
  function renderFicha(id) {
    var rec = recipeById(id);
    if (!rec) { location.hash = '#/pratos'; return; }
    var isDish = rec.type === 'PRATO';
    var batch = batchCostSafe(rec);
    var porcao = isDish && rec.yieldAmount > 0 ? batch / rec.yieldAmount : 0;

    var itemsHtml = (rec.items || []).map(function (item, idx) {
      var units = unitsForDim(itemDim(item));
      if (units.indexOf(item.unit) < 0) units.push(item.unit);
      var opts = units.map(function (u) {
        return '<option value="' + u + '"' + (u === item.unit ? ' selected' : '') + '>' + u + '</option>';
      }).join('');
      return '<div class="item-ficha">' +
        '<div class="quem">' + esc(itemName(item)) + '</div>' +
        '<div class="custo-item">' + fmtBRL(itemCost(item)) + '</div>' +
        '<div class="quanto"><input type="text" inputmode="decimal" data-qty="' + idx + '" value="' + numStr(item.quantity) + '" aria-label="Quantidade">' +
        '<select data-unit="' + idx + '" aria-label="Unidade">' + opts + '</select></div>' +
        '<button class="link-remover" data-remove="' + idx + '">remover item</button>' +
        '</div>';
    }).join('');

    // Opções para adicionar: ingredientes e preparos que não geram ciclo.
    var addOpts = state.ingredients.map(function (i) {
      return '<option value="ing:' + i.id + '">' + esc(i.name) + '</option>';
    }).join('');
    var prepOpts = state.recipes.filter(function (r) {
      return r.type === 'PREPARO' && r.id !== rec.id && !usesRecipe(r.id, rec.id);
    }).map(function (r) {
      return '<option value="sub:' + r.id + '">' + esc(r.name) + ' (preparo)</option>';
    }).join('');
    if (prepOpts) addOpts += '<optgroup label="Preparos (sub-receitas)">' + prepOpts + '</optgroup>';

    var yieldHtml = isDish
      ? '<div class="campo"><label>Rende quantas porções?</label>' +
        '<input type="text" inputmode="decimal" id="f-yield" value="' + numStr(rec.yieldAmount) + '">' +
        '<span class="dica">Quantas porções esta receita inteira rende.</span></div>'
      : '<div class="linha-form"><div class="campo"><label>Rendimento total</label>' +
        '<input type="text" inputmode="decimal" id="f-yield" value="' + numStr(rec.yieldAmount) + '"></div>' +
        '<div class="campo"><label>Unidade do rendimento</label><select id="f-yieldunit">' +
        ['g', 'kg', 'ml', 'L', 'un'].map(function (u) {
          return '<option value="' + u + '"' + (u === (rec.yieldUnit || 'g') ? ' selected' : '') + '>' + u + '</option>';
        }).join('') + '</select></div></div>' +
        '<p class="dica">Ex.: o molho rende 500 g. Quem usar este preparo paga o custo proporcional.</p>';

    var pricingHtml = '';
    if (isDish) {
      pricingHtml =
        '<div class="cartao"><h2>Custos e metas do prato</h2><div class="grade-form duas">' +
        campoNum('f-pack', 'Embalagem por porção (R$)', rec.packagingPerPortion, 'Saquinho, pote, tampa, o que sai junto em cada porção.') +
        campoNum('f-labor', 'Mão de obra e operação por porção (R$)', rec.laborPerPortion, 'O custo de fazer e servir cada porção.') +
        campoNum('f-margin', 'Margem desejada (%)', rec.marginPct, 'Quanto você quer que sobre de margem no preço.') +
        campoNum('f-target', 'CMV alvo (%)', rec.targetFoodCostPct, 'Teto do custo da porção dentro do preço. O padrão da casa é 28%.') +
        campoNum('f-fees', 'Taxas por venda (%)', rec.feesPct, 'Cartão e outras taxas que saem de cada venda.') +
        '<div class="campo"><label>Categoria do imposto</label><select id="f-taxcat">' +
        '<option value="preparo"' + (rec.taxCategory !== 'revenda' ? ' selected' : '') + '>Preparado no local (tem redução)</option>' +
        '<option value="revenda"' + (rec.taxCategory === 'revenda' ? ' selected' : '') + '>Bebida ou industrializado (sem redução)</option>' +
        '</select><span class="dica">Define a alíquota usada, conforme a tela de Regras.</span></div>' +
        campoNum('f-current', 'Preço atual no cardápio (R$)', rec.currentPrice, 'Preenchendo, o app compara com o sugerido e mostra o diagnóstico.') +
        '</div></div>';
    }

    var resultHtml = '';
    if (isDish && (rec.items || []).length && rec.yieldAmount > 0) {
      resultHtml = resultPanel(rec, batch, porcao);
    } else if (!isDish && (rec.items || []).length) {
      var unitCost = 0;
      try { unitCost = E.recipeUnitCost(state, rec); } catch (err) {}
      var usos = usedByRecipes(rec.id);
      resultHtml = '<div class="cartao"><h2>Custo deste preparo</h2>' +
        '<p>Custo do lote: <strong>' + fmtBRL(batch) + '</strong>, ou <strong>' +
        fmtCustoUnit(unitCost, rec.yieldUnit || 'g') + '</strong>.</p>' +
        (usos.length ? '<p class="dica">Usado em: ' + usos.map(function (u) { return esc(u.name); }).join(', ') + '.</p>'
          : '<p class="dica">Ainda não entra em nenhum prato.</p>') + '</div>';
    }

    var usosD = usedByRecipes(rec.id);
    var deleteDisabled = usosD.length > 0;

    view.innerHTML =
      '<a class="voltar" href="#/pratos">← Pratos e preparos</a>' +
      '<div class="cabecalho-pagina"><div><h1>' + (isDish ? 'Prato' : 'Preparo') + (rec.example ? ' <span class="selo">Exemplo</span>' : '') + '</h1></div></div>' +
      '<div class="cartao"><h2>Ficha técnica</h2><div class="grade-form">' +
      '<div class="campo"><label>Nome</label><input type="text" id="f-name" value="' + esc(rec.name) + '"></div>' +
      yieldHtml + '</div>' +
      '<hr class="separador"><h2 style="font-size:1rem">Itens da ficha</h2>' +
      (itemsHtml || '<div class="vazio">Nenhum item ainda. Adicione o primeiro ingrediente abaixo.</div>') +
      '<div class="total-lote"><span>Custo total da receita</span><span>' + fmtBRL(batch) + '</span></div>' +
      (isDish ? '<p class="dica" style="margin-top:8px">Custo da porção (receita ÷ ' + numStr(rec.yieldAmount) + ' porções): <strong>' + fmtBRL(porcao) + '</strong></p>' : '') +
      '<div class="linha-form" style="margin-top:12px"><div class="campo" style="flex:2"><label>Adicionar item</label>' +
      '<select id="f-add">' + addOpts + '</select></div>' +
      '<button class="btn" id="btn-add" ' + (addOpts ? '' : 'disabled') + '>Adicionar</button></div>' +
      '</div>' +
      pricingHtml + resultHtml +
      '<div class="cartao"><h2>Excluir</h2>' +
      (deleteDisabled
        ? '<p class="dica">Esta ficha entra em ' + usosD.map(function (u) { return esc(u.name); }).join(', ') +
          ', então não dá para excluir agora. Remova o item dessas fichas primeiro.</p>'
        : '<p class="dica">Excluir apaga esta ficha e os itens dela. Ingredientes não são apagados.</p>') +
      '<button class="btn perigo pequeno" id="btn-del" ' + (deleteDisabled ? 'disabled' : '') + '>Excluir esta ficha</button></div>';

    // Ligações
    document.getElementById('f-name').addEventListener('change', function (ev) {
      rec.name = ev.target.value.trim() || rec.name; save(); render();
    });
    document.getElementById('f-yield').addEventListener('change', function (ev) {
      rec.yieldAmount = parseNum(ev.target.value); save(); render();
    });
    var yu = document.getElementById('f-yieldunit');
    if (yu) yu.addEventListener('change', function (ev) { rec.yieldUnit = ev.target.value; save(); render(); });
    view.querySelectorAll('[data-qty]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        rec.items[Number(inp.getAttribute('data-qty'))].quantity = parseNum(inp.value); save(); render();
      });
    });
    view.querySelectorAll('[data-unit]').forEach(function (sel) {
      sel.addEventListener('change', function () {
        rec.items[Number(sel.getAttribute('data-unit'))].unit = sel.value; save(); render();
      });
    });
    view.querySelectorAll('[data-remove]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        rec.items.splice(Number(btn.getAttribute('data-remove')), 1); save(); render();
      });
    });
    var btnAdd = document.getElementById('btn-add');
    if (btnAdd) btnAdd.addEventListener('click', function () {
      var v = document.getElementById('f-add').value;
      var kind = v.split(':')[0], refId = v.split(':')[1];
      if (kind === 'ing') {
        var ing = ingredientById(refId);
        rec.items.push({ ingredientId: refId, quantity: 100, unit: ing ? ing.packageUnit : 'g' });
      } else {
        var sub = recipeById(refId);
        rec.items.push({ subRecipeId: refId, quantity: 100, unit: sub && sub.yieldUnit ? sub.yieldUnit : 'g' });
      }
      save(); render();
    });
    if (isDish) {
      var bind = function (id, fn) {
        var el = document.getElementById(id);
        if (el) el.addEventListener('change', function () { fn(parseNum(el.value)); save(); render(); });
      };
      bind('f-pack', function (n) { rec.packagingPerPortion = n; });
      bind('f-labor', function (n) { rec.laborPerPortion = n; });
      bind('f-margin', function (n) { rec.marginPct = n; });
      bind('f-target', function (n) { rec.targetFoodCostPct = n; });
      bind('f-fees', function (n) { rec.feesPct = n; });
      bind('f-current', function (n) { rec.currentPrice = n > 0 ? n : null; });
      document.getElementById('f-taxcat').addEventListener('change', function (ev) {
        rec.taxCategory = ev.target.value; save(); render();
      });
    }
    var btnDel = document.getElementById('btn-del');
    if (btnDel) btnDel.addEventListener('click', function () {
      if (!confirm('Excluir a ficha "' + rec.name + '"?')) return;
      state.recipes = state.recipes.filter(function (r) { return r.id !== rec.id; });
      save(); location.hash = '#/pratos';
    });
  }

  function campoNum(id, label, value, dica) {
    return '<div class="campo"><label for="' + id + '">' + label + '</label>' +
      '<input type="text" inputmode="decimal" id="' + id + '" value="' + numStr(value) + '">' +
      (dica ? '<span class="dica">' + dica + '</span>' : '') + '</div>';
  }

  function resultPanel(rec, batch, porcao) {
    var res;
    try { res = E.priceDish(state, rec); } catch (err) { return ''; }
    if (!res || res.suggestedRounded == null) {
      return '<div class="aviso">Com margem, imposto e taxas somando 100% ou mais, não existe preço que feche a conta. Reveja as metas deste prato ou as alíquotas nas Regras.</div>';
    }
    var d = res.decomposition;
    var total = d.total > 0 ? d.total : res.suggestedRounded;
    function pct(v) { return Math.max(0, (v / total) * 100).toFixed(2); }
    var barra =
      '<div class="barra" role="img" aria-label="Decomposição do preço sugerido">' +
      '<div class="seg-custo" style="width:' + pct(d.custo) + '%"></div>' +
      '<div class="seg-imposto" style="width:' + pct(d.imposto) + '%"></div>' +
      '<div class="seg-taxas" style="width:' + pct(d.taxas) + '%"></div>' +
      '<div class="seg-margem" style="width:' + pct(d.margem) + '%"></div></div>' +
      '<div class="legenda-barra">' +
      '<div class="li"><span><span class="cor cor-custo"></span>Custo certo (porção, embalagem e mão de obra)</span><b>' + fmtBRL(d.custo) + '</b></div>' +
      '<div class="li"><span><span class="cor cor-imposto"></span>Imposto (' + fmtPct(res.taxPct, 2) + ')</span><b>' + fmtBRL(d.imposto) + '</b></div>' +
      '<div class="li"><span><span class="cor cor-taxas"></span>Taxas (' + fmtPct(res.feesPct) + ')</span><b>' + fmtBRL(d.taxas) + '</b></div>' +
      '<div class="li"><span><span class="cor cor-margem"></span>Margem que sobra</span><b>' + fmtBRL(d.margem) + '</b></div>' +
      '</div>';
    var canais = res.channels.map(function (ch) {
      return '<tr><td>' + esc(ch.name) + (ch.commissionPct ? ' <span style="color:var(--cinza)">(' + fmtPct(ch.commissionPct, 0) + ')</span>' : '') +
        '</td><td class="num">' + (ch.price == null ? '—' : fmtBRL(ch.price)) + '</td></tr>';
    }).join('');
    var diag = '';
    if (res.current) {
      var c = res.current;
      if (c.perdaPorPrato > 0.004) {
        diag = '<div class="diagnostico ruim"><strong>Diagnóstico do preço atual (' + fmtBRL(c.price) + '):</strong> ' +
          'o CMV está em ' + fmtPct(c.cmv) + ' e sobram ' + fmtBRL(c.sobra) + ' por prato. ' +
          'Contra o sugerido, ficam <strong>' + fmtBRL(c.perdaPorPrato) + ' por prato na mesa</strong>. ' +
          'Em 100 pratos, são ' + fmtBRL(c.perdaPorPrato * 100) + '.</div>';
      } else {
        diag = '<div class="diagnostico bom"><strong>Diagnóstico do preço atual (' + fmtBRL(c.price) + '):</strong> ' +
          'o CMV está em ' + fmtPct(c.cmv) + ' e sobram ' + fmtBRL(c.sobra) + ' por prato, em linha com o sugerido.</div>';
      }
    }
    return '<section class="resultado"><span class="rotulo">Preço sugerido</span>' +
      '<div class="sugerido">' + fmtBRL(res.suggestedRounded) + '</div>' +
      '<p style="margin:0">É o maior entre o preço pela margem e o preço pelo CMV alvo, para nenhum dos dois ficar para trás.</p>' +
      '<div class="grade-res">' +
      '<div class="cel"><span>Custo da porção</span><b>' + fmtBRL(res.porcao) + '</b></div>' +
      '<div class="cel"><span>Custo certo</span><b>' + fmtBRL(res.custoCerto) + '</b></div>' +
      '<div class="cel"><span>Pela margem (' + fmtPct(rec.marginPct, 0) + ')</span><b>' + (res.priceByMargin == null ? '—' : fmtBRL(res.priceByMargin)) + '</b></div>' +
      '<div class="cel"><span>Pelo CMV alvo (' + fmtPct(rec.targetFoodCostPct, 0) + ')</span><b>' + (res.priceByCmv == null ? '—' : fmtBRL(res.priceByCmv)) + '</b></div>' +
      '<div class="cel"><span>CMV no sugerido</span><b>' + fmtPct(res.cmvAtSuggested) + '</b></div>' +
      '</div>' + barra + diag + '</section>' +
      '<div class="cartao"><h2>Preço por canal</h2>' +
      '<p class="ajuda">O mesmo prato, com a comissão de cada canal embutida, para a sobra ser a mesma em todos eles. Ajuste as comissões nas Regras.</p>' +
      '<table class="simples"><thead><tr><th>Canal</th><th class="num">Preço no canal</th></tr></thead><tbody>' +
      canais + '</tbody></table></div>';
  }

  /* ---------------- tela: ingredientes ---------------- */
  function renderIngredientes() {
    var cards = state.ingredients.map(function (ing) {
      var unit = E.ingredientUnitCost(ing);
      var porPacote = unit * E.toBase(1, ing.packageUnit);
      return '<a class="item-lista" href="#/ingrediente/' + ing.id + '">' +
        '<div class="nome">' + esc(ing.name) + '</div>' +
        '<div class="meta">Compra: ' + fmtBRL(ing.purchasePrice) + ' por ' + numStr(ing.packageSize) + ' ' + esc(ing.packageUnit) +
        (ing.yieldPct < 100 ? ', rendimento de ' + fmtPct(ing.yieldPct, 0) : '') + '</div>' +
        '<div class="numeros"><div class="numero"><span>Custo real</span><b>' + fmtCustoUnit(porPacote, ing.packageUnit) + '</b></div></div></a>';
    }).join('');
    view.innerHTML =
      '<div class="cabecalho-pagina"><div><h1>Ingredientes</h1>' +
      '<p class="ajuda">Cadastre pelo preço da embalagem que você compra. Se o ingrediente perde peso na limpeza, informe o rendimento: o app calcula o custo real do que vai para o prato.</p></div>' +
      '<div class="acoes"><button class="btn dourado" id="btn-ing">+ Novo ingrediente</button></div></div>' +
      (state.ingredients.length ? '<div class="lista">' + cards + '</div>'
        : '<div class="vazio">Nenhum ingrediente ainda.</div>');
    document.getElementById('btn-ing').addEventListener('click', function () {
      var ing = { id: uid('ing'), name: 'Novo ingrediente', purchasePrice: 0, packageSize: 1000, packageUnit: 'g', yieldPct: 100 };
      state.ingredients.push(ing); save();
      location.hash = '#/ingrediente/' + ing.id;
    });
  }

  function renderIngrediente(id) {
    var ing = id ? ingredientById(id) : null;
    if (!ing) { location.hash = '#/ingredientes'; return; }
    var unit = E.ingredientUnitCost(ing);
    var usados = ingredientUsedBy(ing.id);
    view.innerHTML =
      '<a class="voltar" href="#/ingredientes">← Ingredientes</a>' +
      '<div class="cabecalho-pagina"><div><h1>Ingrediente</h1></div></div>' +
      '<div class="cartao"><div class="grade-form duas">' +
      '<div class="campo"><label>Nome</label><input type="text" id="i-name" value="' + esc(ing.name) + '"></div>' +
      campoNum('i-price', 'Preço de compra da embalagem (R$)', ing.purchasePrice, '') +
      campoNum('i-size', 'Tamanho da embalagem', ing.packageSize, '') +
      '<div class="campo"><label>Unidade da embalagem</label><select id="i-unit">' +
      ['g', 'kg', 'ml', 'L', 'un'].map(function (u) {
        return '<option value="' + u + '"' + (u === ing.packageUnit ? ' selected' : '') + '>' + u + '</option>';
      }).join('') + '</select></div>' +
      campoNum('i-yield', 'Rendimento (%)', ing.yieldPct, '100% usa tudo. Se de 1 kg comprado só 700 g viram porção, o rendimento é 70% e o custo real sobe sozinho.') +
      '</div>' +
      '<div class="total-lote" style="margin-top:14px"><span>Custo real por ' + esc(ing.packageUnit) + '</span><span>' +
      fmtCustoUnit(unit * E.toBase(1, ing.packageUnit), ing.packageUnit) + '</span></div>' +
      (usados.length ? '<p class="dica" style="margin-top:8px">Usado em: ' + usados.map(function (u) { return esc(u.name); }).join(', ') +
        '. Mudar o preço aqui recalcula todas essas fichas.</p>' : '') +
      '</div>' +
      '<div class="cartao"><h2>Excluir</h2>' +
      (usados.length
        ? '<p class="dica">Este ingrediente está em fichas, então não dá para excluir agora. Remova o item das fichas primeiro.</p>'
        : '<p class="dica">Excluir apaga o ingrediente do cadastro.</p>') +
      '<button class="btn perigo pequeno" id="btn-del-ing" ' + (usados.length ? 'disabled' : '') + '>Excluir ingrediente</button></div>';
    document.getElementById('i-name').addEventListener('change', function (ev) {
      ing.name = ev.target.value.trim() || ing.name; save(); render();
    });
    var bind = function (fid, fn) {
      var el = document.getElementById(fid);
      el.addEventListener('change', function () { fn(parseNum(el.value)); save(); render(); });
    };
    bind('i-price', function (n) { ing.purchasePrice = n; });
    bind('i-size', function (n) { ing.packageSize = n; });
    bind('i-yield', function (n) { ing.yieldPct = n > 0 ? n : 100; });
    document.getElementById('i-unit').addEventListener('change', function (ev) {
      ing.packageUnit = ev.target.value; save(); render();
    });
    var bd = document.getElementById('btn-del-ing');
    if (bd) bd.addEventListener('click', function () {
      if (!confirm('Excluir o ingrediente "' + ing.name + '"?')) return;
      state.ingredients = state.ingredients.filter(function (i) { return i.id !== ing.id; });
      save(); location.hash = '#/ingredientes';
    });
  }

  /* ---------------- tela: regras ---------------- */
  function renderRegras() {
    var s = state.settings;
    function radio(val, label) {
      return '<label><input type="radio" name="cenario" value="' + val + '"' +
        (s.taxScenario === val ? ' checked' : '') + '> ' + label + '</label>';
    }
    var canaisHtml = s.channels.map(function (ch, idx) {
      return '<div class="linha-form"><div class="campo"><label>Nome do canal</label>' +
        '<input type="text" data-ch-name="' + idx + '" value="' + esc(ch.name) + '"></div>' +
        '<div class="campo" style="max-width:170px"><label>Comissão (%)</label>' +
        '<input type="text" inputmode="decimal" data-ch-pct="' + idx + '" value="' + numStr(ch.commissionPct) + '"></div>' +
        '<button class="btn claro pequeno" data-ch-del="' + idx + '">remover</button></div>';
    }).join('');
    view.innerHTML =
      '<div class="cabecalho-pagina"><div><h1>Regras</h1>' +
      '<p class="ajuda">Alíquotas e comissões que alimentam o cálculo de todos os pratos. Tudo aqui é editável, nada é fixo.</p></div></div>' +
      '<div class="cartao"><h2>Imposto sobre o preço</h2>' +
      '<p class="ajuda">No Brasil o imposto entra por dentro do preço. Escolha o cenário e confira as alíquotas. Os valores de 2027 são os do regime específico de restaurantes da reforma tributária, com redução de 40% para o que é preparado no local.</p>' +
      '<div class="campo" style="margin:12px 0"><label>Cenário</label><div class="radio-linha">' +
      radio('2027', 'Transição 2027 (CBS)') + radio('pleno', 'Regime pleno') + radio('manual', 'Manual (Simples ou outro)') +
      '</div></div>' +
      '<div class="grade-form duas">' +
      campoNum('r-27p', '2027, preparado no local (%)', s.tax2027PreparoPct, 'Padrão: 6,24% (CBS de 10,4% com a redução de 40%).') +
      campoNum('r-27r', '2027, bebida ou industrializado (%)', s.tax2027RevendaPct, 'Padrão: 10,4% (CBS cheia, sem redução).') +
      campoNum('r-fp', 'Regime pleno, preparado no local (%)', s.taxFullPreparoPct, 'Padrão: 15,9%.') +
      campoNum('r-fr', 'Regime pleno, bebida ou industrializado (%)', s.taxFullRevendaPct, 'Padrão: 26,5%.') +
      campoNum('r-man', 'Alíquota manual (%)', s.manualTaxPct, 'Usada quando o cenário é o manual, ex.: a carga efetiva do seu Simples Nacional.') +
      '</div>' +
      '<p class="dica" style="margin-top:10px">Alíquotas futuras são estimativas oficiais e podem mudar quando a lei complementar for regulamentada. Confira com o seu contador.</p></div>' +
      '<div class="cartao"><h2>Canais de venda</h2>' +
      '<p class="ajuda">A comissão de cada canal entra no preço por canal de cada prato.</p>' + canaisHtml +
      '<div style="margin-top:10px"><button class="btn claro pequeno" id="btn-ch-add">+ Adicionar canal</button></div></div>' +
      '<div class="cartao"><h2>Começar de novo</h2>' +
      '<p class="dica">Apaga todos os pratos, ingredientes e regras deste aparelho e volta ao exemplo inicial.</p>' +
      '<button class="btn perigo pequeno" id="btn-reset">Apagar tudo e restaurar o exemplo</button></div>';

    view.querySelectorAll('[name="cenario"]').forEach(function (r) {
      r.addEventListener('change', function () { s.taxScenario = r.value; save(); render(); });
    });
    var bind = function (fid, fn) {
      var el = document.getElementById(fid);
      el.addEventListener('change', function () { fn(parseNum(el.value)); save(); render(); });
    };
    bind('r-27p', function (n) { s.tax2027PreparoPct = n; });
    bind('r-27r', function (n) { s.tax2027RevendaPct = n; });
    bind('r-fp', function (n) { s.taxFullPreparoPct = n; });
    bind('r-fr', function (n) { s.taxFullRevendaPct = n; });
    bind('r-man', function (n) { s.manualTaxPct = n; });
    view.querySelectorAll('[data-ch-name]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        s.channels[Number(inp.getAttribute('data-ch-name'))].name = inp.value.trim() || 'Canal'; save();
      });
    });
    view.querySelectorAll('[data-ch-pct]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        s.channels[Number(inp.getAttribute('data-ch-pct'))].commissionPct = parseNum(inp.value); save();
      });
    });
    view.querySelectorAll('[data-ch-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        s.channels.splice(Number(btn.getAttribute('data-ch-del')), 1); save(); render();
      });
    });
    document.getElementById('btn-ch-add').addEventListener('click', function () {
      s.channels.push({ id: uid('canal'), name: 'Novo canal', commissionPct: 0 }); save(); render();
    });
    document.getElementById('btn-reset').addEventListener('click', function () {
      if (!confirm('Apagar todos os dados deste aparelho e voltar ao exemplo inicial?')) return;
      state = seed(); save(); location.hash = '#/pratos'; render();
    });
  }

  /* ---------------- trava de acesso (código rotativo mensal) ----------------
     O desbloqueio fica salvo neste aparelho, junto da base local, sem expirar:
     depois de entrar uma vez, o app não pede o código de novo. */
  var ACCESS_KEY = 'precificacmv.acesso.v1';
  function acessoLiberado() {
    try { return localStorage.getItem(ACCESS_KEY) === 'ok'; } catch (err) { return false; }
  }
  function liberarAcesso() {
    try { localStorage.setItem(ACCESS_KEY, 'ok'); } catch (err) {}
    document.body.classList.remove('bloqueado');
    render();
  }
  function montarTrava() {
    var form = document.getElementById('form-acesso');
    if (!form || !window.PrecificaAccess) return; // sem a trava carregada, fica bloqueado
    var input = document.getElementById('codigo-acesso');
    var erro = document.getElementById('erro-acesso');
    var botao = document.getElementById('btn-acesso');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      erro.hidden = true;
      botao.disabled = true;
      window.PrecificaAccess.conferirCodigo(input.value, new Date()).then(function (res) {
        botao.disabled = false;
        if (res && res.ok) liberarAcesso();
        else { erro.hidden = false; input.focus(); input.select(); }
      });
    });
    input.focus();
  }

  window.addEventListener('hashchange', function () { if (acessoLiberado()) render(); });
  if (acessoLiberado()) {
    document.body.classList.remove('bloqueado');
    render();
  } else {
    montarTrava();
  }
})();
