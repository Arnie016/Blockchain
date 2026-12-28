// Google's script lives in this empty page and nowhere else, so it cannot see links, forms or addresses on the site.
// It is only opened after the visitor said yes, and it only passes on what /count.js hands it.
const ID = 'G-2S2XBBNT6N'; window.dataLayer = window.dataLayer || []; function gtag() { window.dataLayer.push(arguments); }
if (parent != window) {
  gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' }); gtag('js', new Date());
  addEventListener('message', e => {
    if (e.origin != location.origin || e.source != parent || !e.data?.count) return; const { name, page, more } = e.data.count, about = { page_location: page, page_referrer: '', page_title: 'Take me there' };
    if (!window.set_) { window.set_ = true; gtag('config', ID, { ...about, send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, cookie_domain: location.hostname, cookie_expires: 7776000, cookie_flags: 'SameSite=Lax;Secure' }); const s = document.createElement('script'); s.async = true; s.referrerPolicy = 'no-referrer'; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID; document.head.append(s); }
    gtag('set', about); gtag('event', name, { ...about, ...more, send_to: ID });
  });
  parent.postMessage({ counting: 1 }, location.origin);
}
