const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'src', 'routes', 'landing.tsx');
let content = fs.readFileSync(file, 'utf8');

// Replace constants
content = content.replace(
  'const WHATSAPP_URL = "https://wa.me/8593826375";',
  'const SIGNUP_URL = "/signup";\nconst WHATSAPP_URL = "https://wa.me/8593826375";' // keep WHATSAPP_URL just in case for footer if we want, but user said "instead of navigating to whatsapp message i want to navgate to login page"
);

// Replace all usages of WHATSAPP_URL with SIGNUP_URL
// Except we need to change <a> to <Link> for internal routing where applicable
content = content.replace(
  /<a\s+href=\{WHATSAPP_URL\}\s+target="_blank"\s+rel="noreferrer"\s+className="px-4 h-9 inline-flex items-center gap-1.5 rounded-full bg-emerald text-white text-sm font-medium btn-glow btn-glow-hover"\s*>\s*<MessageCircle className="h-4 w-4" \/>\s*WhatsApp\s*<\/a>/g,
  `<Link to={SIGNUP_URL} className="px-4 h-9 inline-flex items-center gap-1.5 rounded-full bg-emerald text-white text-sm font-medium btn-glow btn-glow-hover"><Sparkles className="h-4 w-4" /> Sign Up</Link>`
);

content = content.replace(
  /<a href=\{WHATSAPP_URL\} target="_blank" rel="noreferrer" className="flex-1 h-10 grid place-items-center rounded-full bg-emerald text-white font-medium">\s*WhatsApp\s*<\/a>/g,
  `<Link to={SIGNUP_URL} className="flex-1 h-10 flex items-center justify-center gap-1.5 rounded-full bg-emerald text-white font-medium"><Sparkles className="h-4 w-4" /> Sign Up</Link>`
);

content = content.replace(
  /<a\s+href=\{WHATSAPP_URL\}\s+target="_blank"\s+rel="noreferrer"\s+className="h-12 px-6 inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 text-navy font-semibold hover:bg-slate-50 transition-colors"\s*>\s*Get Your College Account\s*<\/a>/g,
  `<Link to={SIGNUP_URL} className="h-12 px-6 inline-flex items-center gap-2 rounded-full bg-white border border-slate-200 text-navy font-semibold hover:bg-slate-50 transition-colors">Get Your College Account</Link>`
);

content = content.replace(
  /<a\s+href=\{WHATSAPP_URL\}\s+target="_blank"\s+rel="noreferrer"\s+className="h-14 px-7 inline-flex items-center gap-2.5 rounded-full bg-white text-navy font-semibold shadow-premium hover:-translate-y-0.5 transition-transform"\s*>\s*<MessageCircle className="h-5 w-5 text-emerald" \/>\s*Create My College Account\s*<\/a>/g,
  `<Link to={SIGNUP_URL} className="h-14 px-7 inline-flex items-center gap-2.5 rounded-full bg-white text-navy font-semibold shadow-premium hover:-translate-y-0.5 transition-transform"><Sparkles className="h-5 w-5 text-emerald" /> Create Demo Account</Link>`
);

// Pricing Enterprise CTA
content = content.replace(
  /to=\{p\.name === "Enterprise" \? WHATSAPP_URL : DEMO_URL\}/g,
  `to={p.name === "Enterprise" ? SIGNUP_URL : DEMO_URL}`
);

// Footer Contact link
content = content.replace(
  /\["Contact", WHATSAPP_URL\]/g,
  `["Contact", SIGNUP_URL]`
);

// Footer WhatsApp icon link
content = content.replace(
  /\{ i: MessageCircle, h: WHATSAPP_URL, l: "WhatsApp" \}/g,
  `{ i: Sparkles, h: SIGNUP_URL, l: "Sign Up" }`
);

fs.writeFileSync(file, content, 'utf8');
console.log("Updated landing.tsx successfully!");
