// Isolated regression checks: no database, network, email or payment writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const root = path.resolve(__dirname, '..');
const ts = require('typescript');
const jwt = require('jsonwebtoken');
let token = '', row = null, dbReads = 0;
process.env.ADMIN_ALLOWED_EMAILS = 'owner@example.test,admin@example.test';
process.env.ADMIN_JWT_SECRET = 'test-only-secret-not-used-in-production';
const cache = new Map();
function load(file) {
  const resolved = path.resolve(root, file.endsWith('.ts') ? file : file + '.ts');
  if (cache.has(resolved)) return cache.get(resolved).exports;
  const mod = new Module(resolved, module); cache.set(resolved, mod);
  mod.filename = resolved; mod.paths = Module._nodeModulePaths(path.dirname(resolved));
  const standard = mod.require.bind(mod);
  mod.require = name => {
    if (name === 'server-only') return {};
    if (name === 'next/headers') return { cookies: async () => ({ get: () => token ? { value: token } : undefined, set: () => {} }), headers: async () => new Headers() };
    if (name === '@/app/lib/prisma') return { prisma: { publication: { findUnique: async () => { dbReads++; return row; } } } };
    if (name === '@/app/lib/baseUrl') return { getBaseUrl: async () => 'https://api.example.test' };
    if (name.startsWith('@/')) return load(name.slice(2));
    return standard(name);
  };
  mod._compile(ts.transpileModule(fs.readFileSync(resolved, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, resolved);
  return mod.exports;
}
(async () => {
  const {passportDescription,completeDraftDetails,providerExtraNotes}=load('app/lib/providerDraftPresentation');
  const visaDraft='🌍 **¿Te reciben si vienes de otro país?** No lo indica\n📄 **Qué debes tener:** Pasaporte.';
  assert.equal(passportDescription(visaDraft,'es','all',[]),'🌍 **¿Te reciben si vienes de otro país?** Sí, se aceptan todos los pasaportes.\n📄 **Qué debes tener:** Pasaporte.');
  assert.equal(passportDescription(visaDraft,'es','',[]),visaDraft);
  assert.match(passportDescription(visaDraft,'es','except',['Argentina']),/excepto los de Argentina/);
  assert.match(passportDescription('🌍 **¿Te reciben si vienes de otro país?** No lo indica','es','only',['Chile']),/Se aceptan pasaportes de Chile/);
  assert.equal(completeDraftDetails('📄 **Qué debes tener:** No especificado\n🎁 **Qué incluye:** No especificado\n💬 **Síntesis para ti:** Consulta las fechas.','es',{audience:'',requirements:'Pasaporte',included:'',excluded:''}),'📄 **Qué debes tener:** Pasaporte\n💬 **Síntesis para ti:** Consulta las fechas.');
  assert.equal(providerExtraNotes('Alimentación y supermercado, Alojamiento\nDesayuno buffet',['Alojamiento','Alimentación y supermercado']),'Desayuno buffet');
  assert.equal(providerExtraNotes('No especificado'),'');
  const providerLinks=load('app/lib/providerLinks');
  for(const url of ['javascript:alert(1)','data:text/html,hello','file:///etc/passwd','http://localhost','http://127.0.0.1','http://2130706433','http://0x7f000001','http://[::1]','https://foo.internal','https://user:pass@google.com','https://google.com:1234','//google.com','https://google.com\\@evil.com','https://foo.local'])assert.equal(providerLinks.normalizeProviderLink(url),null);
  assert.equal(providerLinks.normalizeProviderLink('www.travelgrin.com'),'https://www.travelgrin.com/');
  assert.equal(providerLinks.normalizeProviderLink('https://www.google.com/maps/place/Mendoza','map'),'https://www.google.com/maps/place/Mendoza');
  assert.equal(providerLinks.normalizeProviderLink('https://maps.app.goo.gl/abc','map'),'https://maps.app.goo.gl/abc');
  assert.equal(providerLinks.normalizeProviderLink('https://google.com.evil.com/maps','map'),null);
  assert.equal(providerLinks.normalizeProviderLink('https://www.google.com.ar/maps/place/Mendoza','map'),'https://www.google.com.ar/maps/place/Mendoza');
  assert.equal(providerLinks.normalizeProviderLink('person@example.com','email'),'person@example.com');
  assert.equal(providerLinks.normalizeProviderLink('mailto:person@example.com?bcc=other@example.com','email'),null);
  assert.equal(providerLinks.normalizeProviderLink('+54 (261) 123-4567','cellphone'),'+542611234567');
  assert.equal(providerLinks.providerLinksAreSafe({website:'www.travelgrin.com',venues:[{mapUrl:'https://maps.app.goo.gl/abc'}],socialLinksDetailed:[{kind:'email',url:'person@example.com'}],socialLinks:['person@example.com'],images:['data:image/webp;base64,AAAA']}),true);
  assert.equal(providerLinks.providerLinksAreSafe({venues:[{mapUrl:'https://evil.com'}]}),false);
  assert.equal(providerLinks.providerLinksAreSafe({imageAssets:[{url:'javascript:alert(1)'}]}),false);
  assert.equal(providerLinks.providerLinksAreSafe({providerLogo:'data:image/svg+xml;base64,AAAA'}),false);
  assert.equal(providerLinks.providerLinksAreSafe({socialLinksDetailed:[{kind:'web',url:'https://user@google.com'}]}),false);
  assert.equal(providerLinks.providerLinksAreSafe({images:Array(6).fill('https://travelgrin.com/image.jpg')}),false);
  console.log('PASS: 28 provider link and media policy checks');
  const formConfig=load('app/lib/providerFormConfig');
  const formBlocks=[{id:'b',label:'Editable block',taxonomyType:'prestacion'}];
  const formCategories=[{id:'parent',description:'Accommodation',blockId:'b',taxonomyType:'prestacion',isPublicVisible:true},{id:'child',description:'Room',parentId:'parent',taxonomyType:'inherit',isPublicVisible:true}];
  const formSetting={questions:[{blockId:'field-excluded',titles:{},extraBlockIds:[],extraCategoryIds:['child'],excludedCategoryIds:[],maxSelections:12,useDefaultSources:false}]};
  const selectedOptions=()=>formConfig.configuredQuestions(formCategories,formBlocks,formSetting,'es').find(q=>q.key==='field-excluded').options.map(o=>o.id).join(',');
  assert.equal(selectedOptions(),'child');
  formBlocks[0].label='Renamed block'; formCategories[1].description='Renamed room';
  assert.equal(selectedOptions(),'child');
  assert.equal(formConfig.configuredQuestions(formCategories,formBlocks,{questions:[]},'es').find(q=>q.key==='field-included').options.map(o=>o.id).join(','),'parent,child');
  assert.equal(formConfig.configuredQuestions(formCategories,formBlocks,{questions:[{blockId:'field-cost',titles:{},extraBlockIds:[],extraCategoryIds:[],excludedCategoryIds:[],maxSelections:3}]},'es').find(q=>q.key==='field-cost').maxSelections,3);
  console.log('PASS: inherited service taxonomy and stable configured category selection');
  // Exercise the administrative importer using the real mapping block and isolated data.
  const adminSource=fs.readFileSync(path.join(root,'app/tgn-panel-control/ui/AdminPanel.tsx'),'utf8');
  const mappingStart=adminSource.indexOf('    const rawCategories = Array.from(new Set([',adminSource.indexOf('  const applyOferenteToPublication ='));
  const mappingEnd=adminSource.indexOf('    const profileTypes =',mappingStart);
  assert.ok(mappingStart>0 && mappingEnd>mappingStart);
  const mappingJs=ts.transpileModule(adminSource.slice(mappingStart,mappingEnd),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  const mapImported=new Function('extra','selected','categories','resolveCategoryTaxonomyType',`const normalizeStringArray=v=>Array.isArray(v)?v:typeof v==='string'&&v?[v]:[]; const normalizeComparable=v=>String(v).toLowerCase(); ${mappingJs}; return {mappedCategories,mappedSubcategories,categoryModalities};`);
  const mapped=mapImported({category:['Trip'],filterSelections:['Early','Remote']},{},[{id:'c',description:'Trip',taxonomyType:'categoria'},{id:'r',description:'When',taxonomyType:'categoria'},{id:'child',parentId:'r',description:'Early',taxonomyType:'filtro'},{id:'m',description:'Remote',taxonomyType:'modalidad'}],c=>c.taxonomyType);
  assert.deepEqual(mapped.mappedCategories,['Trip','When']);
  assert.deepEqual(mapped.mappedSubcategories,['Early']);
  assert.deepEqual(mapped.categoryModalities,['Remote']);
  console.log('PASS: provider classifications reach their administrative taxonomy fields');


  // Inline review navigation: run the actual event handlers with no payment network.
  const reviewSource = fs.readFileSync(path.join(root,'components/ModalOferente/index.tsx'),'utf8');
  const reviewHandlers = reviewSource.slice(reviewSource.indexOf('  const returnToReview ='),reviewSource.indexOf('  const passportEditor ='));
  const mockReview = new Function('initial', ts.transpileModule(
    'let {step,selectedPlan,formLocked,turnstileToken,basicValid,featuredValid,uploading=false,included="Included",email="test@example.test",emailError="",profileName="Provider",publicationTitle="Title",proposalCategories=["Category"],isOfrezco=true,isIntermediario=false,destinationCountry="Argentina",languages=["es"],description="Description",effectiveCountry="Argentina"}=initial;' +
    'const providerDetails={passportMode:"all",providerStartYear:""},passportCountries=[],contactLinks=[];const normalizeProviderLink=v=>v;let calls=0,botOpen=true,reviewEditingBasic=false,submitting=false,reviewEdit=null,isPreview=false;const reviewSubmitLock={current:false},mediaUploadLock={current:uploading};const window={requestAnimationFrame:()=>0};' +
    'const validateBasic=()=>basicValid,validateFeatured=()=>basicValid&&featuredValid,setStep=v=>{step=v},setReviewEditingBasic=v=>{reviewEditingBasic=v},setIsOpenModalAI=v=>{botOpen=v},setIsReviewSubmitting=v=>{submitting=v},setReviewEdit=v=>{reviewEdit=typeof v==="function"?v(reviewEdit):v};const submit=async()=>{calls++};const toast={error:()=>{}},mt=v=>v;' +
    reviewHandlers +
    'return {goReview,confirmReview,editReviewSection,returnToReview,snapshot:()=>({step,calls,botOpen,reviewEditingBasic,submitting,reviewEdit})};',
    {compilerOptions:{target:ts.ScriptTarget.ES2022}}
  ).outputText);
  const defaults={step:'featured',selectedPlan:'featured',formLocked:false,turnstileToken:'test',basicValid:true,featuredValid:true};
  const flow=mockReview(defaults);
  await flow.confirmReview();
  assert.equal(flow.snapshot().calls,0);
  flow.goReview();
  assert.equal(flow.snapshot().step,'review');
  assert.equal(flow.snapshot().calls,0);
  for (const key of ['identity','title','description','included','notIncluded','classification','contact','price','venue','images','details']) {
    flow.editReviewSection(key);
    assert.equal(flow.snapshot().reviewEdit,key);
    assert.equal(flow.snapshot().step,'review');
    flow.editReviewSection(key);
    assert.equal(flow.snapshot().reviewEdit,null);
  }
  await Promise.all([flow.confirmReview(),flow.confirmReview()]);
  assert.equal(flow.snapshot().calls,1);
  assert.equal(flow.snapshot().botOpen,false);
  assert.equal(flow.snapshot().submitting,false);
  const invalid=mockReview({...defaults,step:'review',featuredValid:false,included:''});
  await invalid.confirmReview();
  assert.equal(invalid.snapshot().step,'review');
  assert.equal(invalid.snapshot().reviewEdit,'included');
  assert.equal(invalid.snapshot().calls,0);
  const invalidVenue=mockReview({...defaults,step:'review',featuredValid:false});
  await invalidVenue.confirmReview();
  assert.equal(invalidVenue.snapshot().reviewEdit,'venue');
  const invalidTitle=mockReview({...defaults,step:'review',basicValid:false,publicationTitle:''});
  await invalidTitle.confirmReview();
  assert.equal(invalidTitle.snapshot().reviewEdit,'title');
  const missingToken=mockReview({...defaults,step:'review',turnstileToken:''});
  await missingToken.confirmReview();
  assert.equal(missingToken.snapshot().calls,0);
  const locked=mockReview({...defaults,step:'review',formLocked:true});
  await locked.confirmReview();
  locked.editReviewSection('identity');
  assert.equal(locked.snapshot().calls,0);
  assert.equal(locked.snapshot().reviewEdit,null);
  const uploading=mockReview({...defaults,step:'review',uploading:true});
  await uploading.confirmReview();
  assert.equal(uploading.snapshot().calls,0);
  assert.ok(reviewSource.includes('isPaidPlan && (step !== "review" || !validateFeatured())'));
  assert.ok(reviewSource.includes('onClick={step === "review" ? () => { void confirmReview(); } : goReview}'));
  assert.ok(reviewSource.includes('reviewMode={step === "review"}'));
  console.log('PASS: document review, inline editing, validation and duplicate click guard');
  // Client-feedback regression checks: isolated from the DB and external services.
  const currency = load('app/lib/currency');
  assert.equal(currency.parseAmount('150.50'), 150.5);
  assert.equal(currency.parseAmount('1.250,75'), 1250.75);
  assert.equal(currency.parseAmount('1,250.75'), 1250.75);
  assert.equal(currency.parseAmount('0'), 0);
  const encoding = load('app/lib/encodingUtils');
  const helpersSource = fs.readFileSync(path.join(root, 'app/tgn-panel-control/ui-modular/shared/helpers.ts'), 'utf8');
  const normalizeStart = helpersSource.indexOf('export function normalizeVisibleText(');
  const normalizeEnd = helpersSource.indexOf('export function normalizeAdminDomTree(', normalizeStart);
  assert.ok(normalizeStart >= 0 && normalizeEnd > normalizeStart);
  const normalizeJs = ts.transpileModule(helpersSource.slice(normalizeStart, normalizeEnd), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const normalizeExports = {};
  new Function('exports', 'cleanAndRepairText', normalizeJs)(normalizeExports, encoding.cleanAndRepairText);
  for (const value of ['¿Qué quiero hacer?', '¿Cuánto cuesta?', 'Estética', 'estética', 'estática', 'INFORMACIÓN']) {
    assert.equal(normalizeExports.normalizeVisibleText(value), value, 'Valid Spanish text must survive normalization: ' + value);
  }
  const dictionary = load('app/lib/translations').translations;
  assert.equal(dictionary.es.heroTitle, 'Elige el país.\nElige tu propósito.\nViaja preparado.');
  assert.equal(dictionary.es.publicarGratis, 'Publica gratis');
  assert.equal(dictionary.it.precio_gratis, 'Gratuito');
  console.log('PASS: client feedback text preservation, decimal prices and neutral homepage copy');
  const auth = load('app/api/_lib/auth');
  const payload = { adminId: 'test-admin', email: 'owner@example.test', role: 'admin' };
  token = jwt.sign({ ...payload, purpose: 'admin-login-otp' }, process.env.ADMIN_JWT_SECRET);
  assert.equal(await auth.getAdminFromCookie(), null, 'OTP must not authenticate a session');
  token = jwt.sign(payload, process.env.ADMIN_JWT_SECRET);
  assert.equal(await auth.getAdminFromCookie(), null, 'Token without purpose claim must be rejected');
  token = jwt.sign({ ...payload, purpose: 'admin-session' }, process.env.ADMIN_JWT_SECRET);
  assert.equal((await auth.getAdminFromCookie()).email, payload.email);
  token = jwt.sign({ ...payload, email: 'removed@example.test', purpose: 'admin-session' }, process.env.ADMIN_JWT_SECRET);
  assert.equal(await auth.getAdminFromCookie(), null, 'Removed admin must be rejected');
  token = jwt.sign(payload, 'wrong-secret'); assert.equal(await auth.getAdminFromCookie(), null);
  token = '';
  const pub = load('app/lib/publicPublication');
  const original = { status: 'active', payments: [{ id: 'pay_1' }], unknownSecretCol: 'leak', fields: { providerEmail: 'private', analytics: { views: 42 }, needsAdminReview: true, extra: { internalNotes: 'private' }, publicText: 'visible' } };
  const cleaned = pub.publicPublication(original);
  assert.equal(cleaned.fields.providerEmail, undefined);
  assert.equal(cleaned.fields.analytics, undefined, 'Analytics must never leak publicly');
  assert.equal(cleaned.fields.needsAdminReview, undefined, 'needsAdminReview must never leak publicly');
  assert.equal(cleaned.fields.extra.internalNotes, undefined);
  assert.equal(cleaned.payments, undefined, 'Payments relation must never leak publicly');
  assert.equal(cleaned.unknownSecretCol, undefined, 'Non-allowlisted columns must never leak publicly');
  assert.equal(original.fields.providerEmail, 'private', 'Sanitizing must not mutate cached admin records');
  assert.equal(pub.isPublicPublication({ status: 'draft' }), false);
  assert.equal(pub.isPublicPublication({ status: 'active', expiration: '2000-01-01' }), false);
  if (fs.existsSync(path.join(root, 'app/api/publications/[id]/route.ts'))) {
    const detail = load('app/api/publications/[id]/route');
    const ctx = { params: Promise.resolve({ id: 'test' }) };
    row = { id: 'test', status: 'draft' };
    assert.equal((await detail.GET(new Request('https://example.test/api/publications/test'), ctx)).status, 404);
    row = { id: 'test', ...original };
    const response = await detail.GET(new Request('https://example.test/api/publications/test'), ctx);
    assert.equal((await response.json()).item.fields.providerEmail, undefined);
    const media = load('app/api/publications/[id]/media/route');
    row = { id: 'test', status: 'active', images: ['data:image/png;base64,aGVsbG8='] };
    const imageRes = await media.GET(new Request('https://example.test/?path='+encodeURIComponent('["images",0]')), ctx);
    assert.equal(imageRes.status, 200); assert.equal(await imageRes.text(), 'hello');
    const reads = dbReads;
    assert.equal((await media.GET(new Request('https://example.test/?path='+encodeURIComponent('["__proto__"]')), ctx)).status, 400);
    assert.equal(dbReads, reads);
    row.status = 'draft'; assert.equal((await media.GET(new Request('https://example.test/?path='+encodeURIComponent('["images",0]')), ctx)).status, 404);
  }
  if (fs.existsSync(path.join(root, 'app/lib/publicationMediaUrls.ts'))) {
    const transform = load('app/lib/publicationMediaUrls').publicationMediaUrls;
    const fixture = { id: 'test', images: ['data:image/png;base64,'+'A'.repeat(100000)] };
    const result = transform(fixture, 'https://example.test');
    assert.ok(JSON.stringify(result).length < 300); assert.ok(fixture.images[0].startsWith('data:'));
    const sitemap = load('app/sitemap').default;
    let pages = 0;
    global.fetch = async () => { pages++; return Response.json({ totalPages: 3, items: [{ id: String(pages), title: 'Estudiar', updatedAt: '2026-01-01' }] }); };
    const entries = await sitemap(); assert.equal(pages, 3);
    assert.equal(entries.filter(e => e.url.includes('/publicacion/')).length, 3);
    const expectedOrigin = new URL(process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').origin;
    assert.ok(entries.every(e => new URL(e.url).origin === expectedOrigin));
  }
  // Proxy header/cookie forwarding & admin route allowlist regression checks
  const adminRoutes = load('app/api/_lib/adminBackendRoutes');
  assert.equal(adminRoutes.getAdminBackendPath(['scraper-settings']), 'admin/scraper-settings');
  assert.equal(adminRoutes.getAdminBackendPath(['travel-service-payments', 'refund']), 'admin/travel-service-payments/refund');
  const catchAllProxySrc = fs.readFileSync(path.join(root, 'app/api/[...path]/route.ts'), 'utf8');
  assert.ok(catchAllProxySrc.includes('getSetCookie()'), 'Catch-all proxy must forward every Set-Cookie header individually');
  assert.ok(catchAllProxySrc.includes('"content-length"'), 'Catch-all proxy must strip upstream content-length after decompression');
  const featuredCheckoutProxySrc = fs.readFileSync(path.join(root, 'app/api/payments/featured/checkout/route.ts'), 'utf8');
  const featuredReturnProxySrc = fs.readFileSync(path.join(root, 'app/api/payments/featured/return/route.ts'), 'utf8');
  assert.ok(featuredCheckoutProxySrc.includes('proxyServiceRequest'), 'Featured checkout route must use proxyServiceRequest');
  assert.ok(!featuredCheckoutProxySrc.includes('backendApiUrl'), 'Featured checkout route must not leak backendApiUrl via GET');
  assert.ok(featuredReturnProxySrc.includes('proxyServiceRequest'), 'Featured return route must use proxyServiceRequest');

  console.log('PASS: admin sessions, OTP isolation, allowlist, private fields, visibility, proxy cookies, media path safety and sitemap/media regression checks');
})().catch(error => { console.error(error); process.exitCode = 1; });
