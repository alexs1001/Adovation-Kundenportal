/* Adovation page tracking. No cookies, no personal data. portal.adovation.de */
(function (w, d, n) {
  var s = d.currentScript,
    site = s && s.getAttribute("data-site");
  if (!site || w.__advT) return;
  w.__advT = 1;
  var url = new URL("/api/track", s.src).href,
    q = new URLSearchParams(location.search),
    dev = /Mobi|Android|iPhone|iPod/i.test(n.userAgent) || w.innerWidth < 768 ? "mobile" : "desktop",
    ref = "",
    map = {
      page_step_view: "step_view",
      lead_form_submit: "form_submit",
      calendly_termin_gebucht: "booking",
    };
  try {
    ref = d.referrer ? new URL(d.referrer).hostname : "";
  } catch {}
  function send(ev, step) {
    var b = {
      site_id: site,
      event: ev,
      step: step || location.pathname,
      path: location.pathname,
      referrer: ref,
      device: dev,
      timestamp: Date.now(),
    };
    ["utm_source", "utm_medium", "utm_campaign", "utm_content"].forEach(function (k) {
      if (q.get(k)) b[k] = q.get(k);
    });
    b = JSON.stringify(b);
    try {
      if (n.sendBeacon && n.sendBeacon(url, b)) return;
    } catch {}
    try {
      fetch(url, { method: "POST", body: b, keepalive: true, mode: "no-cors", credentials: "omit" });
    } catch {}
  }
  function handle(o) {
    var ev = o && typeof o == "object" && map[o.event];
    if (ev) send(ev, o.page_name);
  }
  var dl = (w.dataLayer = w.dataLayer || []),
    push = dl.push;
  var last = location.pathname;
  function view() {
    if (location.pathname != last) {
      last = location.pathname;
      send("page_view");
    }
  }
  send("page_view");
  var h = w.history,
    go = h && h.pushState;
  if (go) {
    h.pushState = function () {
      go.apply(h, arguments);
      view();
    };
    w.addEventListener("popstate", view);
  }
  for (var i = 0; i < dl.length; i++) handle(dl[i]);
  dl.push = function () {
    for (var i = 0; i < arguments.length; i++) handle(arguments[i]);
    return push.apply(dl, arguments);
  };
})(window, document, navigator);
