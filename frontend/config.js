/* ========================================================
   FRONTEND API CONFIGURATION
   API_BASE is the origin of the Node/Express backend (no trailing slash).
   - Local development (localhost / 127.0.0.1 / file://): http://localhost:3000
   - Production: set PRODUCTION_API_BASE below to your live backend URL,
     e.g. 'https://api.yourdomain.com'. While it is empty the site calls
     same-origin '/api/...' (works when the backend serves or proxies the
     frontend); if no backend answers, order.js falls back to its local
     demo flow instead of failing silently.
======================================================== */
window.APP_CONFIG = (function () {
    var PRODUCTION_API_BASE = '';   // <-- REPLACE with your live backend URL
    var local = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' || window.location.protocol === 'file:';
    return { API_BASE: local ? 'http://localhost:3000' : PRODUCTION_API_BASE };
})();
