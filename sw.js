/* Service worker: rende la guida utilizzabile senza internet.
   Al primo avvio salva sul telefono tutti i file dell'app; poi li legge da lì.
   VERSIONE, FILE, VERSIONE_SPRITE e SPRITE sono scritti da tools/costruisci.py: quando un file
   cambia, cambia la versione e il telefono scarica la nuova copia alla prima apertura con internet.
   Le icone (icone/sprite/) stanno in una cache separata, riempita in sottofondo: se qualcuna
   non arriva, l'app funziona lo stesso e mostra il riquadro colorato al suo posto. */
const VERSIONE = "a3c7db54f870";
const FILE = ["./", "index.html", "manifest.webmanifest", "css/app.css", "js/app.js", "js/scan.js", "data/boss.json", "data/carte.json", "data/glossario.json", "data/meta.json", "data/obiettivi.json", "data/oggetti.json", "data/percorso.json", "data/personaggi.json", "data/pillole.json", "data/raccolte.json", "data/sfide.json", "data/stanze.json", "data/termini.json", "data/trasformazioni.json", "data/trinket.json", "data/trofei.json", "icone/apple-touch-icon.png", "icone/icona-192.png", "icone/icona-512.png", "icone/icona-maskable-512.png", "icone/icona.svg"];
const VERSIONE_SPRITE = "e8f123b8244c";
const SPRITE = ["boss-baby-plum","boss-big-horn","boss-blastocyst","boss-blighted-ovum","boss-bluebaby","boss-brownie","boss-bumbino","boss-c-h-a-d","boss-carrion-queen","boss-chimera","boss-chub","boss-clog","boss-clutch","boss-colostomia","boss-conquest","boss-daddy-long-legs","boss-dangle","boss-dark-one","boss-death","boss-delirium","boss-dingle","boss-dogma","boss-famine","boss-fistula","boss-gemini","boss-gish","boss-great-gideon","boss-gurdy-jr","boss-gurdy","boss-gurglings","boss-headless-horseman","boss-hornfel","boss-hush","boss-isaac","boss-it-lives","boss-larry-jr","boss-lil-blub","boss-little-horn","boss-loki","boss-lokii","boss-mama-gurdy","boss-mask-of-infamy","boss-mega-fatty","boss-mega-maw","boss-mega-satan","boss-min-min","boss-mom","boss-moms-heart","boss-monstro-ii","boss-monstro","boss-mother","boss-mr-fred","boss-peep","boss-pestilence","boss-pin","boss-polycephalus","boss-rag-man","boss-rag-mega","boss-reap-creep","boss-rotgut","boss-satan","boss-scolex","boss-singe","boss-sisters-vis","boss-steven","boss-teratoma","boss-the-adversary","boss-the-bloat","boss-the-cage","boss-the-duke-of-flies","boss-the-fallen","boss-the-forsaken","boss-the-frail","boss-the-gate","boss-the-haunt","boss-the-heretic","boss-the-hollow","boss-the-horny-boys","boss-the-husk","boss-the-lamb","boss-the-matriarch","boss-the-pile","boss-the-rainmaker","boss-the-scourge","boss-the-shell","boss-the-siren","boss-the-stain","boss-the-visage","boss-the-wretched","boss-triachnid","boss-tuff-twins","boss-turdlet","boss-turdlings","boss-ultra-greed","boss-war","boss-widow","boss-wormwood","c1","c10","c11","c12","c13","c14","c15","c16","c17","c18","c19","c2","c20","c21","c22","c23","c24","c25","c26","c27","c28","c29","c3","c30","c31","c32","c33","c34","c35","c36","c37","c38","c39","c4","c40","c41","c42","c43","c44","c45","c46","c47","c48","c49","c5","c50","c51","c52","c53","c54","c55","c56","c57","c58","c59","c6","c60","c61","c62","c63","c64","c65","c66","c67","c68","c69","c7","c70","c71","c72","c73","c74","c75","c76","c77","c78","c79","c8","c80","c81","c82","c83","c84","c85","c86","c87","c88","c89","c9","c90","c91","c92","c93","c94","c95","c96","c97","g1","g10","g11","g12","g13","g14","g15","g16","g17","g18","g19","g2","g20","g21","g22","g23","g24","g25","g26","g27","g28","g29","g3","g30","g31","g32","g33","g34","g4","g5","g6","g7","g8","g9","o1","o10","o100","o101","o102","o103","o104","o105","o106","o107","o108","o109","o11","o110","o111","o112","o113","o114","o115","o116","o117","o118","o119","o12","o120","o121","o122","o123","o124","o125","o126","o127","o128","o129","o13","o130","o131","o132","o133","o134","o135","o136","o137","o138","o139","o14","o140","o141","o142","o143","o144","o145","o146","o147","o148","o149","o15","o150","o151","o152","o153","o154","o155","o156","o157","o158","o159","o16","o160","o161","o162","o163","o164","o165","o166","o167","o168","o169","o17","o170","o171","o172","o173","o174","o175","o176","o177","o178","o179","o18","o180","o181","o182","o183","o184","o185","o186","o187","o188","o189","o19","o190","o191","o192","o193","o194","o195","o196","o197","o198","o199","o2","o20","o200","o201","o202","o203","o204","o205","o206","o207","o208","o209","o21","o210","o211","o212","o213","o214","o215","o216","o217","o218","o219","o22","o220","o221","o222","o223","o224","o225","o226","o227","o228","o229","o23","o230","o231","o232","o233","o234","o236","o237","o238","o239","o24","o240","o241","o242","o243","o244","o245","o246","o247","o248","o249","o25","o250","o251","o252","o253","o254","o255","o256","o257","o258","o259","o26","o260","o261","o262","o263","o264","o265","o266","o267","o268","o269","o27","o270","o271","o272","o273","o274","o275","o276","o277","o278","o279","o28","o280","o281","o282","o283","o284","o285","o286","o287","o288","o289","o29","o290","o291","o292","o293","o294","o295","o296","o297","o298","o299","o3","o30","o300","o301","o302","o303","o304","o305","o306","o307","o308","o309","o31","o310","o311","o312","o313","o314","o315","o316","o317","o318","o319","o32","o320","o321","o322","o323","o324","o325","o326","o327","o328","o329","o33","o330","o331","o332","o333","o334","o335","o336","o337","o338","o339","o34","o340","o341","o342","o343","o344","o345","o346","o347","o348","o349","o35","o350","o351","o352","o353","o354","o355","o356","o357","o358","o359","o36","o360","o361","o362","o363","o364","o365","o366","o367","o368","o369","o37","o370","o371","o372","o373","o374","o375","o376","o377","o378","o379","o38","o380","o381","o382","o383","o384","o385","o386","o387","o388","o389","o39","o390","o391","o392","o393","o394","o395","o396","o397","o398","o399","o4","o40","o400","o401","o402","o403","o404","o405","o406","o407","o408","o409","o41","o410","o411","o412","o413","o414","o415","o416","o417","o418","o419","o42","o420","o421","o422","o423","o424","o425","o426","o427","o428","o429","o430","o431","o432","o433","o434","o435","o436","o437","o438","o439","o44","o440","o441","o442","o443","o444","o445","o446","o447","o448","o449","o45","o450","o451","o452","o453","o454","o455","o456","o457","o458","o459","o46","o460","o461","o462","o463","o464","o465","o466","o467","o468","o469","o47","o470","o471","o472","o473","o474","o475","o476","o477","o478","o479","o48","o480","o481","o482","o483","o484","o485","o486","o487","o488","o489","o49","o490","o491","o492","o493","o494","o495","o496","o497","o498","o499","o5","o50","o500","o501","o502","o503","o504","o505","o506","o507","o508","o509","o51","o510","o511","o512","o513","o514","o515","o516","o517","o518","o519","o52","o520","o521","o522","o523","o524","o525","o526","o527","o528","o529","o53","o530","o531","o532","o533","o534","o535","o536","o537","o538","o539","o54","o540","o541","o542","o543","o544","o545","o546","o547","o548","o549","o55","o550","o551","o552","o553","o554","o555","o556","o557","o558","o559","o56","o560","o561","o562","o563","o564","o565","o566","o567","o568","o569","o57","o570","o571","o572","o573","o574","o575","o576","o577","o578","o579","o58","o580","o581","o582","o583","o584","o585","o586","o588","o589","o590","o591","o592","o593","o594","o595","o596","o597","o598","o599","o6","o60","o600","o601","o602","o603","o604","o605","o606","o607","o608","o609","o610","o611","o612","o614","o615","o616","o617","o618","o619","o62","o621","o622","o623","o624","o625","o626","o627","o628","o629","o63","o631","o632","o633","o634","o635","o636","o637","o638","o639","o64","o640","o641","o642","o643","o644","o645","o646","o647","o649","o65","o650","o651","o652","o653","o654","o655","o657","o658","o659","o66","o660","o661","o663","o664","o665","o667","o668","o669","o67","o670","o671","o672","o673","o674","o675","o676","o677","o678","o679","o68","o680","o681","o682","o683","o684","o685","o686","o687","o688","o689","o69","o690","o691","o692","o693","o694","o695","o696","o697","o698","o699","o7","o70","o700","o701","o702","o703","o704","o705","o706","o707","o708","o709","o71","o710","o711","o712","o713","o714","o715","o716","o717","o719","o72","o720","o721","o722","o723","o724","o725","o726","o727","o728","o729","o73","o730","o731","o732","o74","o75","o76","o77","o78","o79","o8","o80","o81","o82","o83","o84","o85","o86","o87","o88","o89","o9","o90","o91","o92","o93","o94","o95","o96","o97","o98","o99","pillola","t1","t10","t100","t101","t102","t103","t104","t105","t106","t107","t108","t109","t11","t110","t111","t112","t113","t114","t115","t116","t117","t118","t119","t12","t120","t121","t122","t123","t124","t125","t126","t127","t128","t129","t13","t130","t131","t132","t133","t134","t135","t136","t137","t138","t139","t14","t140","t141","t142","t143","t144","t145","t146","t147","t148","t149","t15","t150","t151","t152","t153","t154","t155","t156","t157","t158","t159","t16","t160","t161","t162","t163","t164","t165","t166","t167","t168","t169","t17","t170","t171","t172","t173","t174","t175","t176","t177","t178","t179","t18","t180","t181","t182","t183","t184","t185","t186","t187","t188","t189","t19","t2","t20","t21","t22","t23","t24","t25","t26","t27","t28","t29","t3","t30","t31","t32","t33","t34","t35","t36","t37","t38","t39","t4","t40","t41","t42","t43","t44","t45","t46","t48","t49","t5","t50","t51","t52","t53","t54","t55","t56","t57","t58","t59","t6","t60","t61","t62","t63","t64","t65","t66","t67","t68","t69","t7","t70","t71","t72","t73","t74","t75","t76","t77","t78","t79","t8","t80","t81","t82","t83","t84","t85","t86","t87","t88","t89","t9","t90","t91","t92","t93","t94","t95","t96","t97","t98","t99"];

const CACHE = "isaac-guida-" + VERSIONE;
const CACHE_SPRITE = "isaac-sprite-" + VERSIONE_SPRITE;
const URL_SPRITE = (n) => new URL("icone/sprite/" + n + ".png", self.location).href;

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(FILE.map((f) => new Request(f, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((nomi) => Promise.all(nomi
        .filter((n) => (n.startsWith("isaac-guida-") && n !== CACHE) || (n.startsWith("isaac-sprite-") && n !== CACHE_SPRITE))
        .map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
  riempiSprite();
});

// scarica le icone che mancano nella cache, a gruppi; gli errori non bloccano nulla
let riempimento = null;
function riempiSprite() {
  if (!riempimento) {
    riempimento = (async () => {
      const c = await caches.open(CACHE_SPRITE);
      const presenti = new Set((await c.keys()).map((r) => r.url.split("?")[0]));
      const mancano = SPRITE.map(URL_SPRITE).filter((u) => !presenti.has(u));
      for (let i = 0; i < mancano.length; i += 40) {
        await Promise.allSettled(mancano.slice(i, i + 40).map(async (u) => {
          const r = await fetch(u);
          if (r.ok) await c.put(u, r);
        }));
      }
    })().catch(() => {}).finally(() => { riempimento = null; });
  }
  return riempimento;
}

// l'app lo chiede a ogni avvio, così un riempimento interrotto riprende
self.addEventListener("message", (e) => {
  if (e.data === "riempi-sprite") e.waitUntil(riempiSprite());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  if (new URL(req.url).pathname.includes("/icone/sprite/")) {
    e.respondWith(
      caches.open(CACHE_SPRITE).then(async (c) => {
        const salvata = await c.match(req, { ignoreSearch: true });
        if (salvata) return salvata;
        try {
          const r = await fetch(req);
          if (r.ok) c.put(req.url.split("?")[0], r.clone());
          return r;
        } catch (err) {
          return Response.error();
        }
      })
    );
    return;
  }
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      // le pagine (es. un link aperto con #/voce/...) usano sempre index.html
      const chiave = req.mode === "navigate" ? "./" : req;
      const salvata = await c.match(chiave, { ignoreSearch: true });
      if (salvata) return salvata;
      try {
        return await fetch(req);
      } catch (err) {
        return (await c.match("./")) || Response.error();
      }
    })
  );
});
