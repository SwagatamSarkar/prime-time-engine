// v8.34: the one HTML escape. Pure. Text that reaches innerHTML (team names, a share link later) goes through it.
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => MAP[c]);
