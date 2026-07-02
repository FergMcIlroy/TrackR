(function () {
  "use strict";

  const STORAGE_KEY = "ledger:data";
  const EMOJI = {
    Food: "🍽️", Transport: "🚗", Housing: "🏠", Fun: "🎉", Other: "🗂️", Income: "💰",
  };
  const DEFAULT_BUDGETS = [
    { name: "Food", limit: 400 },
    { name: "Transport", limit: 150 },
    { name: "Housing", limit: 1200 },
    { name: "Fun", limit: 150 },
    { name: "Other", limit: 200 },
  ];

  let state = {
    transactions: [],
    budgets: DEFAULT_BUDGETS,
  };
  let month = new Date();
  month.setDate(1);
  let editingCategory = null;
  let formType = "expense";

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        state.transactions = data.transactions || [];
        state.budgets = data.budgets || DEFAULT_BUDGETS;
      }
    } catch (e) {
      console.error("load failed", e);
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error("save failed", e);
    }
  }

  function money(n) {
    const sign = n < 0 ? "-" : "";
    return `${sign}$${Math.abs(n).toFixed(2)}`;
  }

  function todayISO() {
    return new Date().toISOString().slice(0, 10);
  }

  function monthLabel(d) {
    return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  }

  function monthTx() {
    const y = month.getFullYear(), m = month.getMonth();
    return state.transactions.filter((t) => {
      const d = new Date(t.date + "T00:00:00");
      return d.getFullYear() === y && d.getMonth() === m;
    });
  }

  function render() {
    document.getElementById("monthLabel").textContent = monthLabel(month);

    const tx = monthTx();
    const sorted = [...tx].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    let running = 0;
    const withBalance = [...sorted].reverse().map((t) => {
      running += t.amount;
      return { ...t, balance: running };
    }).reverse();

    const totalIncome = tx.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
    const totalExpense = tx.filter((t) => t.amount < 0).reduce((s, t) => s + t.amount, 0);
    const totalBudget = state.budgets.reduce((s, b) => s + Number(b.limit || 0), 0);
    const spentPct = totalBudget > 0 ? Math.min(100, (-totalExpense / totalBudget) * 100) : 0;

    document.getElementById("statIncome").textContent = money(totalIncome);
    document.getElementById("statSpent").textContent = money(totalExpense);
    document.getElementById("statBudget").textContent = money(totalBudget);
    const netEl = document.getElementById("statNet");
    netEl.textContent = money(totalIncome + totalExpense);
    netEl.className = "stat-value mono " + (totalIncome + totalExpense >= 0 ? "mint" : "coral");

    const dialArc = document.getElementById("dialArc");
    const circumference = 2 * Math.PI * 40;
    const offset = circumference - (spentPct / 100) * circumference;
    dialArc.setAttribute("stroke-dasharray", circumference.toFixed(1));
    dialArc.setAttribute("stroke-dashoffset", offset.toFixed(1));
    dialArc.setAttribute("stroke", spentPct >= 100 ? "#FF9184" : spentPct > 85 ? "#F0A93C" : "#4FE3B0");
    document.getElementById("dialPct").textContent = `${spentPct.toFixed(0)}%`;

    renderCategories(tx);
    renderTxList(withBalance);
  }

  function renderCategories(tx) {
    const grid = document.getElementById("catGrid");
    grid.innerHTML = "";
    state.budgets.forEach((b) => {
      const spent = -tx.filter((t) => t.category === b.name && t.amount < 0)
        .reduce((s, t) => s + t.amount, 0);
      const pct = b.limit > 0 ? Math.min(100, (spent / b.limit) * 100) : 0;
      const over = b.limit > 0 && spent > b.limit;

      const card = document.createElement("div");
      card.className = "cat-card";

      if (editingCategory === b.name) {
        card.innerHTML = `
          <div class="cat-top">
            <div class="cat-name"><span class="cat-emoji">${EMOJI[b.name] || "📁"}</span>${b.name}</div>
            <button class="cat-edit" data-edit="${b.name}">done</button>
          </div>
          <input type="number" min="0" class="limit-input mono" data-limit="${b.name}" value="${b.limit}" />
        `;
      } else {
        card.innerHTML = `
          <div class="cat-top">
            <div class="cat-name"><span class="cat-emoji">${EMOJI[b.name] || "📁"}</span>${b.name}</div>
            <button class="cat-edit" data-edit="${b.name}">edit limit</button>
          </div>
          <div class="cat-bar-track"><div class="cat-bar-fill" style="width:${pct}%; background:${over ? "#FF6B5B" : "#00B37E"}"></div></div>
          <div class="cat-figures ${over ? "over" : ""} mono">${money(spent)} of ${money(b.limit)}</div>
        `;
      }
      grid.appendChild(card);
    });

    grid.querySelectorAll("[data-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const name = btn.getAttribute("data-edit");
        editingCategory = editingCategory === name ? null : name;
        render();
      });
    });
    grid.querySelectorAll("[data-limit]").forEach((input) => {
      input.addEventListener("input", (e) => {
        const name = input.getAttribute("data-limit");
        const val = parseFloat(e.target.value);
        state.budgets = state.budgets.map((b) =>
          b.name === name ? { ...b, limit: isNaN(val) ? 0 : val } : b
        );
        save();
        renderCategories(monthTx());
        renderSummaryOnly();
      });
      input.focus();
    });
  }

  function renderSummaryOnly() {
    const tx = monthTx();
    const totalIncome = tx.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
    const totalExpense = tx.filter((t) => t.amount < 0).reduce((s, t) => s + t.amount, 0);
    const totalBudget = state.budgets.reduce((s, b) => s + Number(b.limit || 0), 0);
    const spentPct = totalBudget > 0 ? Math.min(100, (-totalExpense / totalBudget) * 100) : 0;
    document.getElementById("statBudget").textContent = money(totalBudget);
    const dialArc = document.getElementById("dialArc");
    const circumference = 2 * Math.PI * 40;
    const offset = circumference - (spentPct / 100) * circumference;
    dialArc.setAttribute("stroke-dashoffset", offset.toFixed(1));
    dialArc.setAttribute("stroke", spentPct >= 100 ? "#FF9184" : spentPct > 85 ? "#F0A93C" : "#4FE3B0");
    document.getElementById("dialPct").textContent = `${spentPct.toFixed(0)}%`;
  }

  function renderTxList(withBalance) {
    const list = document.getElementById("txList");
    if (withBalance.length === 0) {
      list.innerHTML = `<div class="tx-empty">No entries yet. Add one above to start the month's ledger.</div>`;
      return;
    }
    list.innerHTML = withBalance.map((t) => `
      <div class="tx-row">
        <div class="tx-icon">${EMOJI[t.category] || "📁"}</div>
        <div class="tx-main">
          <div class="tx-desc">${escapeHtml(t.description)}</div>
          <div class="tx-meta mono">${t.date.slice(5)} · ${t.category}</div>
        </div>
        <div class="tx-amount mono ${t.amount < 0 ? "neg" : "pos"}">${money(t.amount)}</div>
        <button class="tx-del" data-del="${t.id}" aria-label="Delete ${escapeHtml(t.description)}">×</button>
      </div>
    `).join("");

    list.querySelectorAll("[data-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-del");
        state.transactions = state.transactions.filter((t) => t.id !== id);
        save();
        render();
      });
    });
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function setupForm() {
    document.getElementById("fDate").value = todayISO();
    const expenseBtn = document.getElementById("typeExpense");
    const incomeBtn = document.getElementById("typeIncome");
    const categorySelect = document.getElementById("fCategory");

    expenseBtn.addEventListener("click", () => {
      formType = "expense";
      expenseBtn.classList.add("active");
      incomeBtn.classList.remove("active");
      categorySelect.disabled = false;
    });
    incomeBtn.addEventListener("click", () => {
      formType = "income";
      incomeBtn.classList.add("active");
      expenseBtn.classList.remove("active");
      categorySelect.disabled = true;
    });

    document.getElementById("entryForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const errorEl = document.getElementById("formError");
      errorEl.textContent = "";

      const desc = document.getElementById("fDesc").value.trim();
      const date = document.getElementById("fDate").value || todayISO();
      const amtRaw = document.getElementById("fAmount").value;
      const amt = parseFloat(amtRaw);

      if (!desc) {
        errorEl.textContent = "Enter a description.";
        return;
      }
      if (isNaN(amt) || amt <= 0) {
        errorEl.textContent = "Enter an amount greater than zero.";
        return;
      }

      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        date,
        description: desc,
        category: formType === "income" ? "Income" : categorySelect.value,
        amount: formType === "income" ? amt : -amt,
      };
      state.transactions.push(entry);
      save();

      document.getElementById("fDesc").value = "";
      document.getElementById("fAmount").value = "";
      render();
    });
  }

  function setupMonthSwitch() {
    document.getElementById("prevMonth").addEventListener("click", () => {
      month = new Date(month.getFullYear(), month.getMonth() - 1, 1);
      render();
    });
    document.getElementById("nextMonth").addEventListener("click", () => {
      month = new Date(month.getFullYear(), month.getMonth() + 1, 1);
      render();
    });
  }

  load();
  setupForm();
  setupMonthSwitch();
  render();
})();
