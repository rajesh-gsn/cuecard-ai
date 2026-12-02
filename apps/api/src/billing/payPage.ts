/** Hosted checkout page. Opened in a normal browser tab because extension pages can't load checkout.js. */
export function renderPayPage(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="referrer" content="no-referrer" />
<title>Sponsor a video — CueCard</title>
<style>
  :root { color-scheme: dark; }
  body { margin:0; min-height:100vh; display:grid; place-items:center; background:#0a1020; color:#f1f5f9;
    font:15px/1.5 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; }
  main { box-sizing:border-box; width:min(92vw,380px); background:#fbf6e9; color:#1c1c2b; border-radius:16px; padding:22px 22px 20px;
    box-shadow:0 0 0 3px #fbf6e9, 0 0 0 4px #1b2a4e55, 0 20px 50px #0008; }
  h1 { font:700 22px/1.2 "Iowan Old Style","Palatino Linotype",Georgia,serif; margin:0 0 4px; color:#1b2a4e; }
  p { margin:6px 0; color:#3d3d52; }
  .title { font-weight:600; color:#1c1c2b; word-break:break-word; }
  .price { font:700 30px/1 Georgia,serif; margin:14px 0 4px; color:#1b2a4e; }
  button { width:100%; margin-top:14px; padding:12px; border:0; border-radius:12px; font:700 15px inherit;
    background:#e6c068; color:#0a1020; cursor:pointer; }
  button:disabled { opacity:.55; cursor:default; }
  .share { display:none; box-sizing:border-box; width:100%; margin-top:14px; padding:12px; border-radius:12px; text-align:center;
    font:700 15px inherit; background:#128c4a; color:#fff; text-decoration:none; }
  .note { font-size:12px; color:#5b5b73; }
  a { color:#1b2a4e; }
  .ok { color:#047857; font-weight:600; } .err { color:#be123c; }
</style>
</head>
<body>
<main>
  <h1>♠ Sponsor this video</h1>
  <p class="title" id="title">Loading…</p>
  <div class="price" id="price"></div>
  <p class="note" id="terms"></p>
  <button id="pay" disabled>Pay</button>
  <p id="msg" class="note"></p>
  <a id="share" class="share" target="_blank" rel="noopener">Share on WhatsApp</a>
  <p class="note"><a href="/terms.html">Terms</a> · <a href="/privacy.html">Privacy</a> · <a href="/refund.html">Refunds</a></p>
</main>
<script>
(function () {
  var p = new URLSearchParams(location.hash.slice(1));
  var videoId = p.get('v') || '';
  var $ = function (id) { return document.getElementById(id); };
  var msg = function (t, cls) { $('msg').textContent = t; $('msg').className = 'note ' + (cls || ''); };

  function api(path, opts) {
    opts = opts || {};
    opts.headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    return fetch(path, opts).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, body: j }; }); });
  }

  function loadCheckout() {
    return new Promise(function (resolve, reject) {
      if (window.Razorpay) return resolve();
      var s = document.createElement('script');
      s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.onload = resolve; s.onerror = function () { reject(new Error('Could not load the payment form.')); };
      document.head.appendChild(s);
    });
  }

  if (!videoId) { $('title').textContent = 'This link is incomplete.'; msg('Open it from the CueCard extension.', 'err'); return; }

  api('/api/billing/quote?videoId=' + encodeURIComponent(videoId)).then(function (q) {
    if (!q.ok) { $('title').textContent = 'Something went wrong.'; msg(q.body.error || 'Please try again.', 'err'); return; }
    var b = q.body;
    $('title').textContent = b.title || ('Video ' + b.videoId);
    if (b.free) { $('price').textContent = 'Free'; msg('This video does not need sponsoring.', 'ok'); return; }
    if (b.status === 'active') { $('price').textContent = 'Already sponsored'; msg('Someone already paid for this video. Return to the YouTube tab and continue.', 'ok'); return; }
    $('price').textContent = '₹' + b.priceInr;
    $('terms').textContent = 'One payment pays for processing this video once (up to ' + b.maxWindows + ' two-minute stretches). Everyone who opens it afterwards gets the cards for free.';
    $('pay').textContent = 'Pay ₹' + b.priceInr; $('pay').disabled = false;
  }).catch(function () { msg('Could not reach the server.', 'err'); });

  $('pay').addEventListener('click', function () {
    $('pay').disabled = true; msg('Opening payment…');
    api('/api/billing/order', { method: 'POST', body: JSON.stringify({ videoId: videoId }) }).then(function (o) {
      if (!o.ok) throw new Error(o.body.error || 'Could not start payment.');
      var order = o.body;
      return loadCheckout().then(function () {
        var rzp = new window.Razorpay({
          key: order.keyId, amount: order.amount, currency: order.currency, order_id: order.orderId,
          name: 'CueCard', description: order.description,
          theme: { color: '#1b2a4e' },
          handler: function (r) {
            msg('Confirming payment…');
            api('/api/billing/verify', { method: 'POST', body: JSON.stringify({
              orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }) })
              .then(function (v) {
                if (!v.ok) throw new Error(v.body.error || 'Verification failed.');
                $('price').textContent = '✓ Thank you!';
                $('terms').textContent = "You've unlocked this video for everyone. Anyone who opens it in CueCard now gets its cue cards free.";
                $('pay').style.display = 'none';
                var link = location.origin + '/?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + videoId);
                var text = 'I just sponsored this video on CueCard AI, so anyone can get its travel, recipe and fact-check cards free: ' + link;
                $('share').href = 'https://wa.me/?text=' + encodeURIComponent(text);
                $('share').style.display = 'block';
                msg('Return to the YouTube tab. CueCard will continue by itself.', 'ok');
              }).catch(function (e) { msg(e.message + ' If you were charged, it will be applied within a minute.', 'err'); });
          },
          modal: { ondismiss: function () { $('pay').disabled = false; msg(''); } }
        });
        rzp.open();
      });
    }).catch(function (e) { $('pay').disabled = false; msg(e.message, 'err'); });
  });
})();
</script>
</body>
</html>`;
}
