(() => {
  const PROVIDERS = {
    zepto: {
      label: 'Zepto',
      url: (q) => `https://www.zeptonow.com/search?query=${encodeURIComponent(q)}`,
    },
    blinkit: {
      label: 'Blinkit',
      url: (q) => `https://blinkit.com/s/?q=${encodeURIComponent(q)}`,
    },
    swiggy: {
      label: 'Swiggy Instamart',
      url: (q) =>
        `https://www.swiggy.com/instamart/search?custom_back=true&query=${encodeURIComponent(q)}`,
    },
  };

  const INGREDIENTS = [
    { name: 'Byadagi Dried Chillies', qty: '8 whole' },
    { name: 'Pure Cow Ghee', qty: '3 tbsp' },
    { name: 'Coriander & Cumin Seeds', qty: '1.5 tbsp' },
  ];

  let activeProvider = 'zepto';

  function renderCart() {
    const titleEl = document.getElementById('cart-provider-title');
    const listEl = document.getElementById('demo-ingredients');
    if (!titleEl || !listEl) return;
    const meta = PROVIDERS[activeProvider];
    titleEl.textContent = `🛒 ${meta.label} Basket`;
    listEl.innerHTML = INGREDIENTS.map(
      (item) => `
      <div class="ing-item">
        <span>${item.name} <span style="color:#94a3b8">(${item.qty})</span></span>
        <a href="${meta.url(item.name)}" target="_blank" rel="noreferrer">Add ↗</a>
      </div>`,
    ).join('');
  }

  document.querySelectorAll('.flip-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const wrap = btn.closest('.flip-wrap');
      if (wrap) wrap.classList.toggle('flipped');
    });
  });

  document.querySelectorAll('.qc-pill[data-provider]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeProvider = btn.getAttribute('data-provider') || 'zepto';
      renderCart();
      const wrap = btn.closest('.flip-wrap');
      if (wrap) wrap.classList.add('flipped');
    });
  });

  // Live countdown timer on Kitchen card
  const timerBtn = document.getElementById('demo-timer');
  let remaining = 480;
  let running = false;
  if (timerBtn) {
    setInterval(() => {
      if (!running || remaining <= 0) return;
      remaining -= 1;
      const m = String(Math.floor(remaining / 60)).padStart(2, '0');
      const s = String(remaining % 60).padStart(2, '0');
      timerBtn.textContent = remaining === 0 ? '✓ Done!' : `⏱ ${m}:${s}`;
      if (remaining === 0) running = false;
    }, 1000);

    timerBtn.addEventListener('click', () => {
      if (remaining === 0) remaining = 480;
      running = !running;
      const m = String(Math.floor(remaining / 60)).padStart(2, '0');
      const s = String(remaining % 60).padStart(2, '0');
      timerBtn.textContent = running ? `⏸ ${m}:${s}` : `⏱ ${m}:${s}`;
    });
  }

  // Ask CueCard interactive answers
  const ANSWERS = {
    open: 'Open verified stop: Mavalli Tiffin Rooms (MTR 1924, ★4.5, 12m drive @ 04:12). Hype Filter flagged Old Indiranagar Roastery as permanently closed.',
    ingredients:
      'Kundapur Ghee Roast (3 servings, 8m timer): Byadagi Dried Chillies (8 whole), Pure Cow Ghee (3 tbsp), Coriander & Cumin Seeds (1.5 tbsp).',
    fact: '[VERIFIED @ 11:20] RBI raised the UPI Lite per-transaction offline limit from ₹500 to ₹1,000 with a ₹5,000 wallet cap.',
  };

  const askForm = document.getElementById('ask-form');
  const askInput = document.getElementById('ask-input');
  const askAnswer = document.getElementById('ask-answer');

  function showAnswer(q) {
    if (!askAnswer) return;
    const lower = q.toLowerCase();
    let text = ANSWERS.open;
    if (/ingredient|cook|recipe|ghee|kitchen/.test(lower)) text = ANSWERS.ingredients;
    else if (/fact|claim|rbi|upi|verify|receipt/.test(lower)) text = ANSWERS.fact;
    askAnswer.textContent = text;
    askAnswer.classList.add('visible');
  }

  if (askForm && askInput) {
    askForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (askInput.value.trim()) showAnswer(askInput.value.trim());
    });
  }

  document.querySelectorAll('.chip-btn[data-q]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const q = chip.getAttribute('data-q') || '';
      if (askInput) askInput.value = q;
      showAnswer(q);
    });
  });

  renderCart();
})();
