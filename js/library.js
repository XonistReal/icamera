// The library: where every look is kept, what it feels like, and how to find it or its neighbours.
//
// To add looks: write a line under its shelf in LINES below: id, three to eight tags, and optionally `=` with the measured
// picture. To add a shelf: put it in SHELVES and start a block with `# category shelf`. `node test.js` checks both.
//
// The fifteen signs after `=` come from rendering each look over four test pictures (a portrait, a bright landscape, dusk, an
// indoor table) and comparing with the plain pictures. In order: brightness, red against green, yellow against blue, colour
// strength, contrast, lifted blacks, fine detail, grain, then the seven strongest ways in which looks change a coarse picture.
// Signs run 0-9a-z. The tags warm, cold, bright, dark, vivid, faded, contrasty, gentle, soft, crisp, grainy and black-and-white
// were set from the same measurements. The other tags were given by eye.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });
IC.Library = (() => {
  const s = (key, label, blurb) => ({ key, label, blurb }), copies = s('copies', 'Copies of copies', 'One machine filming or recording another');
  const shelves = {
    film: [
      s('everyday', 'Everyday', 'Corner shop rolls for any light'), s('click', 'Disposable cameras', 'Wind on and hope'), s('portrait', 'Portrait', 'Calm skin and gentle tones'), s('night', 'Night and glow', 'Lamps that bloom, and film pushed in the dark'),
      s('mono', 'Black and white', 'Silver, from smooth to coal'), s('bold', 'Bold colour', 'Slides, crossed baths and burning skies'), s('faded', 'Old and faded', 'Albums, attics and prints left in the sun'),
      s('strange', 'Backwards and strange', 'Loaded the wrong way, or lit by another sun'), s('reels', 'Home movies', 'Tiny frames, holes and all'), s('cinema', 'Cinema', 'Big screens and news crews'), copies],
    tape: [
      s('camcorder', 'Family camcorder', 'Birthdays, weddings and long afternoons'), s('vhs', 'VHS', 'The living room cassette'), s('eight', '8 mm tape', 'Small tapes from bags and beaches'), s('night', 'Night watch', 'Street lamps, infrared and shop cameras'),
      s('tube81', 'Shop tape, 1981', 'Yellow walls, lilac skies, copies of copies'),
      s('broadcast', 'Broadcast', 'Studios, news vans and aerials'), s('early', 'Early reels', 'Open reels and tube cameras'), s('digital', 'Digital tape', 'The last tapes, crisp and blocky'), s('damaged', 'Damaged', 'Chewed, paused, rewound and worn out'), copies],
    digi: [
      s('early', 'Early 2000s', 'Pocket cameras and hard flash'), s('phone', 'Phone cameras', 'Folding phones with pinhead lenses'), s('webcam', 'Webcams and toys', 'Slow lines and plastic cameras'), s('night', 'Night', 'Flash, smears and restless grain'),
      s('modes', 'Scene modes', 'The little icons on the dial'), s('broken', 'Broken', 'Squeezed, sliced and badly saved'), copies],
    bent: [
      s('pretty', 'Pretty', 'Gentle faults, soft colours'), s('colour', 'Colour', 'Brightness turned into rainbows'), s('ink', 'Ink and line', 'Outlines, etchings and lit screens'), s('negative', 'Upside-down light', 'Where bright and dark trade places'),
      s('sync', 'Sync and tearing', 'Lines that slip, lean and let go'), s('feedback', 'Feedback', 'Echoes, trails and tunnels'), s('mirror', 'Mirrors and tiles', 'Memory read in the wrong order'), s('chaos', 'Total chaos', 'Hardly a picture left'),
      s('camera', 'Security camera', 'The lobby camera after somebody opened it'), s('compact', 'Broken compact', 'Pocket cameras with crossed wires'), copies],
  };

  // category shelf, then one look a line: id tags =measured
  const LINES = `
# film everyday
film-everyday everyday classic day =knnbq4hclmjjgig
film-coolgreen everyday city day calm =klnbr4iclklkekg
film-drugstore everyday 90s family classic warm vivid contrasty crisp =mqoft4jcoqlhhik
film-half everyday travel diary classic grainy =jnnbq5helljjgig
film-disc 80s family nostalgic grainy =kmm9p8ghjkjhhgh
film-party party flash fun holiday warm =jmobt3hemkkkejg
emul-daylight everyday classic day crisp =jln9q4jdkjjkggi
emul-snapshot everyday family nostalgic warm crisp =mloaoajdlijgihh
emul-contact strip frame classic contrasty grainy =imn9u5hfjiehpli
emul-calmslide calm holiday 70s day =kln9s4i9ljkjgfh
# film click
film-click-lens disposable plastic city travel day cold vivid
film-click disposable plastic 90s holiday family day nostalgic
film-click-flash disposable flash party 90s night friends plastic
film-click-sun disposable plastic sunset dreamy glow summer leak
film-click-warm disposable plastic summer nostalgic warm skin travel
film-click-teal disposable plastic moody cinema faded glow blue
film-click-mono disposable plastic black-and-white grainy 90s street
film-click-pool disposable plastic underwater beach summer holiday blue
film-click-glovebox disposable plastic old damaged nostalgic orange leak
# film portrait
film-portrait skin calm classic people =nmnaq9h8lklfihe
film-medium skin clean classic people warm =moodr5i7nnmigkg
film-wedding wedding dreamy romantic skin bright gentle =ymn9jpe8kjt7pic
film-instant instant party skin nostalgic =mmmar7e9kkkeeii
film-coldinstant instant winter dreamy sad cold =kmjap7d9gljgcil
emul-portrait skin people calm classic warm bright crisp =omoat7j8mjngjeh
# film bold
film-slide nature travel classic warm vivid crisp =kooet2jaookkeji
film-archive 60s travel classic nostalgic warm =hopcs2hanmfjehi
film-tunnel strange party tunnel warm vivid contrasty crisp =jppgv2keppjlfkk
film-underwater beach underwater strange blue cold vivid contrasty grainy =lgjgw3jghgxo8ot
film-winter winter snow clean travel contrasty crisp =nmlbu4iajmqifhk
film-holiday summer holiday sunset nostalgic warm vivid =mprfs5ibqmhfiid
film-cross strange 90s fashion warm vivid bright contrasty crisp =onofz2kcolnccjn
emul-slide nature travel clean contrasty crisp =jmnat3k9kkkkdgi
emul-cross strange 90s fashion green contrasty crisp =ikmav3kajikj9ik
emul-longnight strange quiet city bright contrasty crisp =pipcx3k9ngqgegc
# film night
film-night night city glow neon =koncr4gdlnkjhhi
film-lamplight cosy indoor evening glow warm vivid =jpthr4fdslbeige
film-concert concert party stage red warm vivid grainy =ftpjo2hiotcnjhl
film-pushed night gritty city moody grainy =homcr2jhlojodki
emul-nightred night glow neon dreamy warm vivid bright grainy =spoeqcglmmocpdm
emul-nightfog night glow dreamy ghostly warm bright grainy =vpodllemllqardl
emul-nobackday glow dreamy day grainy =noncr6illmlhkej
emul-blueglow glow dreamy night neon cold bright grainy =plgbs7hlcjsfhfp
emul-coldneon neon glow night purple cold vivid bright grainy =tsbkljem5rr5kez
emul-evening evening moody indoor cinema cold dark grainy =eki9m3hkejjregn
emul-pushed night gritty moody grainy =jkm8t6jgjikjegj
# film mono
film-silver classic calm timeless black-and-white =jij0s4g8cchghag
film-street street gritty city classic black-and-white dark grainy =fij0r2hfccekfah
film-club night concert gritty moody black-and-white contrasty grainy =iij0u2gfccghg9g
film-ortho early portrait timeless old black-and-white =gil3s3ddecejg9f
film-sepia sepia old early sad faded dark soft =fjn6q3bdhdajh9f
film-noir moody scary night crime black-and-white dark grainy =9ii1q1hibcapcbk
film-irbw dreamy nature glow ghostly black-and-white contrasty soft =nhj0v3decckdj9f
film-xray scary strange graphic black-and-white contrasty =nhi2z2fdbclcf6f
film-wetplate old early haunted portrait black-and-white dark gentle soft =dik1ha8adccmheg
emul-finesilver classic calm timeless black-and-white =jij0r4h9cchhhag
emul-coarsesilver gritty street moody black-and-white contrasty grainy =nij0u5jicckdi8f
emul-ghostsilver glow dreamy ghostly romantic black-and-white soft grainy =mhi1t6cjcckei9h
emul-blindred early portrait old timeless black-and-white =hil2nafaecehgbg
emul-line graphic ink strange black-and-white contrasty crisp =kij0y3laccjff6f
# film faded
film-seventies 70s nostalgic family yellow warm vivid =mnthr6hcsjgeijc
film-pinkalbum 70s nostalgic family pink bright gentle =rpmbgnfckmlamjh
film-sunbleached nostalgic dreamy sad blue cold bright gentle =wjj8bzdafhs8lnd
film-postcard beach summer holiday 60s warm vivid bright gentle =pooejig8nmjbgoe
film-expired old nostalgic green damaged warm vivid grainy =lkrfr6ieqghffld
film-starch early old dreamy painting faded grainy =ikn7kbfhiggjifh
emul-expired old nostalgic green 90s grainy =liqdr6jgochffjh
film-leak leak summer nostalgic orange warm vivid contrasty =mnqdv4gcokifjgc
film-toy leak fun summer orange warm vivid contrasty soft =nptiu4cbrkednfc
# film strange
film-redscale orange strange sunset warm vivid =jtyqn5fbwk06p9j
film-tungday blue moody evening cold =jmhcq5icenomeio
film-fakeir pink nature trippy warm vivid bright contrasty crisp =okqdv3jbnfmlw0m
film-blueprint blue graphic old strange cold gentle soft =jibcelda2ekecln
emul-backwarm orange strange sunset warm vivid dark =ervml3hctk09jcp
emul-backgreen green scary strange moody vivid dark grainy =afrep4hfn63f5mx
emul-backneon yellow neon strange glow warm vivid grainy =hsxqt3jnwj04ibv
emul-otherworld blue strange ghostly cold faded crisp =kig7r4kd7bfaedf
emul-backmirror blue strange underwater cold vivid crisp =hagds3jea6rpbhz
# film reels
film-super8 home-movie 70s family nostalgic warm vivid soft grainy =jprfq4dhqmehhie
film-super8bw home-movie early old damaged black-and-white grainy =gik1r2ekdcejgah
emul-eight home-movie strip 60s nostalgic dark contrasty soft grainy =bln7z4drgf7ntvi
emul-supereight home-movie strip 70s glow warm vivid grainy =fpqdt3frki4ivpm
emul-eightnight home-movie strip night glow warm contrasty grainy =jnpdv3dlkg8gvnv
# film cinema
film-cinema50 cinema clean day bright =nnmcq8halnohhjh
film-twocolour cinema early 30s old warm grainy =lopdnagfnlfdhje
film-threestrip cinema 50s fashion glamour warm vivid =nqqhs6iaqplghli
film-doc16 cinema documentary 70s news grainy =jnmbp4hhkmjlgjh
emul-cinema cinema calm clean grainy =jlm8mahkjiijghi
emul-bypass cinema gritty moody war faded grainy =hkl6s3jmhhjledj
emul-sixteen cinema documentary 70s news grainy =jll8q4hnijllggj
# tape camcorder
tape-home-video 90s family home-movie nostalgic gentle soft =hlm7ka6hiiglghh
tape-soft-480 dreamy 90s home-movie glow faded soft =hll6k91ehihlfhi
tape-golden-haze dreamy sunset romantic summer warm soft =jnobla3gmkgigig
tape-living-room cosy indoor evening family warm gentle soft =gmo9ia7hkidjhih
tape-birthday-92 90s party family indoor grainy =hmn9k9dlkjglgjh
tape-winter-window winter sad quiet home-movie cold faded gentle soft =ikj5id4fehikghj
tape-wedding wedding dreamy romantic 80s soft =mlm7kf0ciikhigg
tape-compact-garden summer family nostalgic home-movie soft =imn8lb6jjjhjghh
# tape vhs
tape-vhs-first 80s classic everyday soft =glm8l88hiigmfih
tape-vhs-ep 80s lo-fi television grainy =hlm8k9jqiihlgih
tape-long-play 80s lo-fi nostalgic television faded grainy =gkl6k9fohhglghh
tape-copy-of-copy lo-fi 80s damaged grainy =hll7m7hpiihmfhh
tape-svhs-concert concert stage 90s party dark grainy =fnnan5gmkmeneij
# tape eight
tape-hi8-daylight 90s day travel clean =hlm7k9ahiihlgih
tape-hi8-night 90s night gritty city dark gentle grainy =dml8i7gnhjdoejk
tape-eight-86 80s nostalgic family home-movie gentle grainy =glm7j9cliiflghi
tape-eight-pool 80s summer beach nostalgic sad cold faded gentle =llk6igakfhjhihi
tape-europe-91 90s travel holiday sad =ill7kb9jhiilghi
tape-better-tape 90s clean everyday soft =glm7k88diigmgih
tape-beach-holiday beach summer holiday 90s warm =mnocr8egnmmjfjg
tape-skate 90s street fun fisheye soft =glm8m78fiigmgki
# tape night
tape-night-street night street moody city cold dark gentle soft =9lj7g49kfjcsdjl
tape-nightshot night scary green ghostly vivid grainy =j7qgs6bkk0jlhhp
tape-security security crime scary street black-and-white grainy =hhj0l8goccejieh
tape-security-colour security crime street green faded gentle grainy =gjl5j9iqgfflhhg
# tape tube81
tape-department-store soft glow 80s yellow nostalgic television warm
tape-lilac-street 80s purple glow street nostalgic documentary soft
tape-violet-copy purple soft 80s dreamy orange ghostly glow
tape-torn-store damaged 80s glitch yellow television soft
# tape broadcast
tape-broadcast-tube 70s television classic =hlm7k99eijgkfig
tape-stage-tube concert stage 80s television soft =fmnan57hkkgneii
tape-beta-news news 80s television =gmm8l7ahjjgmfih
tape-beta-93 night 90s television moody dark =fll7p49ihifndgj
tape-umatic-news news 80s television street =hlm8n7ekjjhlfih
tape-umatic-art 80s painting strange red grainy =gnnal7clklgmfii
tape-inch-1981 80s television stage glamour soft =gnnam77dkmgmejh
tape-quad-1968 60s television stage =hmn9l8dikkglfjg
tape-antenna television night lo-fi 80s =gmm8n5fhijfldig
# tape early
tape-reel-1970 70s old documentary lo-fi black-and-white gentle grainy =fij0j9ipccekhdh
tape-reel-protest 70s street documentary gritty black-and-white =hhj0t4otccfjf9h
tape-bw-tube 60s dreamy ghostly television black-and-white dark gentle soft =cij0j66gcccngdi
tape-portable-tube 80s nostalgic lo-fi faded gentle soft =gjn6ib6iifgmhgh
tape-toy-mono lo-fi scary 80s fun black-and-white soft grainy =fhj0n57pccekgbh
# tape digital
tape-mini-digital 2000s clean everyday faded =fkk6n6ffghhmehi
tape-digital-dusk 2000s evening sad blue cold faded gentle =hlj6ka9ifiilfhk
tape-digital-dropout 2000s glitch damaged =glm7l8aiiigmfih
# tape damaged
tape-bad-tracking damaged glitch 80s =hlm7kakthiglgih
tape-attic-tape damaged old sad faded grainy =ijl4heeofehkjfi
tape-vhs-rental damaged 80s scary glitch dark =emm8k5nsjjfoeji
tape-compact-crease damaged 90s home-movie grainy =hlm7kacmiiglghh
tape-paused glitch scary 80s faded gentle =hkl6jakshhglghh
tape-search glitch fast 80s faded gentle =hkl5janwfhfkgjg
tape-rewind glitch fast 80s cold faded =gkk6k9nxfggmgih
tape-tape-ends glitch damaged haunted sad faded =jkl5gfqvgggjjkh
tape-colour-killer glitch damaged television faded grainy =hkl7jaeohhglghh
tape-weak-tape damaged glitch haunted faded =hkl6n8othhhkffh
# digi early
digi-firstmega 90s everyday clean cold =jkk7s5ddfiljefi
digi-holiday 2000s holiday summer travel warm vivid contrasty =mooet6d9onlhfkg
digi-lastccd 2000s everyday clean =kmmas5c8kkljehg
digi-earlyslr 2000s clean people skin =jlm7p6d7iijjghf
digi-superzoom 2000s travel nature =lmmbt6b9kllifig
digi-floppy 90s lo-fi everyday =llm9t6cfjjmifhg
digi-party 2000s party flash fun contrasty =knmbw4cakmmldhl
digi-mirror 2000s flash selfie dreamy cold contrasty soft =klk9w48chkmjdfk
digi-birthday 2000s party family date-stamp warm vivid contrasty =noqdu7ccplkfghe
# digi phone
digi-flipphone 2000s phone lo-fi everyday soft =ikm7s48hihjkegg
digi-clamshell 2000s phone selfie skin romantic bright soft =onmat88ckmnfhfh
digi-concert 2000s phone concert party lo-fi grainy =hnnbq4dkllhldih
# digi webcam
digi-webcamnight webcam night lonely blue cold dark grainy =dkj7m4goeihqdij
digi-chat webcam lo-fi 2000s people soft =klm7r69iihjifff
digi-keychain toy lo-fi fun 90s warm contrasty grainy =klpau4dlmhjjeff
digi-cereal toy lo-fi fun dreamy cold faded soft =jkk6s41hfhkkfei
digi-greytoy toy graphic fun 90s black-and-white contrasty grainy =lij0x4tlccjeh8f
# digi night
digi-dusk evening dreamy glow 2000s soft =komct55bknmkehj
digi-lastbus night city glow travel warm bright contrasty =qnocta9fnloehif
digi-nightflash night flash party people warm vivid contrasty soft =lopdu58gomkhfif
digi-afterlight night blue lonely gritty cold vivid dark grainy =eogek8incpkrckq
digi-nightsight night green scary security vivid bright gentle grainy =q1uqinlqp0rkng6
# digi modes
digi-snowblue winter snow blue cold =jlias4aaekomdhn
digi-sunset sunset beach romantic orange warm vivid soft =irsiq489roafiie
digi-flowermode nature flowers dreamy vivid soft =lrngr799nqkjgji
digi-sepiamode sepia nostalgic old warm =kkp9s6bbkcdek8e
digi-whiteout summer dreamy glow bright soft =tmm9rf59kkrajge
digi-window sad quiet dreamy rain cold faded soft =iik4q449ffjkfeh
digi-overcooked fun party summer trippy warm vivid contrasty =mqpiv5d9qqkgemh
# digi broken
digi-attachment lo-fi glitch 90s =kmnbs5dellljejh
digi-webalbum 90s graphic lo-fi warm vivid contrasty =nnodu7jgnmohejh
digi-camcorder glitch 2000s home-movie =mll8r8egiinifih
digi-striplight green city lonely =jjnat5fjkgkjcje
# bent pretty
vbend-sweet fun 80s glow warm bright =pmnbr9h5mkpgihh
vbend-velvet romantic glow dreamy warm bright soft =sloaqd7mmjsfmei
vbend-guns 3d trippy fun =nkl7q8d5ggmfheg
vbend-lagoon blue dreamy underwater cold vivid bright soft =ql8llg850ho05uz
vbend-copper painting nostalgic strange bright =ofnbndf5h7hajcg
vbend-smallgauge purple dreamy sunset vivid bright =ormjnd9fjkc0elx
bend-rose-quartz pink romantic dreamy cold =kqfbo8ha8ngdiaf
bend-soft-rain blue rain sad quiet cold bright =odh8ncf697lbggb
bend-peach-drift pink dreamy romantic soft =lpmdkb64imgis5k
bend-hydrangea purple flowers dreamy cold bright =oodcmcic5li8hk0
bend-jade graphic painting strange vivid =mllejcibggmfjlm
bend-lemon-lilac purple yellow fun cold vivid bright =pmjlpcf9efa06sz
bend-low-battery green moody lonely =gjm9o2hvifhmele
bend-hot-chip purple glow dreamy cold bright =tqjcgreffnl6lnk
bend-wrong-pixel blue strange fun cold =kkiap8g9ac84ded
bend-ultraviolet purple neon party cold vivid =mtajt5d72sd35j8
bend-amber orange screen moody warm vivid =hlwkm3krs90aq8k
# bent colour
vbend-strata orange graphic sunset warm vivid bright =pqtolfd5rg80hlt
vbend-atlas rainbow trippy graphic vivid bright =qimndo9iibpdlk3
vbend-swirl trippy fun strange warm =nknap99clinjkdg
vbend-oil trippy painting strange vivid bright =okndkid5kgjbisk
vbend-planes blue graphic strange cold vivid =frek98e59tmvrf3
vbend-slant rainbow trippy party cold vivid bright =ojjep99odejbhcf
bend-oil-sky rainbow trippy painting vivid dark =bkmif7njgfbrjrr
bend-contour-map rainbow trippy graphic vivid bright contrasty =oplmv1qifmjhw6o
bend-neon-idol neon graphic party green vivid contrasty =gcoew4rkj4gl5ob
bend-stained-glass rainbow painting trippy vivid dark =eilio7kfgbdk8tg
bend-oxide green scary painting vivid dark =8eofi1mfk9bs7y6
bend-sulphur purple yellow strange cold vivid contrasty =lohjw3li8h400o0
bend-sun-rings pink trippy summer vivid bright =rpnllglfknomz8h
bend-blue-hour blue night lonely cold vivid dark =2x2v03cc0z6yjgf
bend-ember orange scary sunset warm vivid dark =eqvnl3kdti0aghc
bend-red-room red scary graphic warm vivid dark =5voj63fcjq0opcd
bend-paperback graphic painting fun =jjmat6mfjgkicic
bend-bubblegum pink fun party cold vivid =mrggs4ne9qhdl6h
# bent ink
vbend-neon neon graphic night dark =3mlab3q5gl7znzj
vbend-blueprint blue graphic drawing cold vivid dark =cz0z3jo40zbiksr
vbend-ink ink graphic drawing black-and-white bright =oij0q7k5cclcjad
vbend-relief graphic drawing screen black-and-white =ihh4q5x59cjhgdh
vbend-dunes orange graphic drawing warm vivid =iksdr5wxocafl8c
vbend-phosphor green screen lo-fi vivid =n5qir7n5k0pljd6
bend-phosphor green screen scary vivid =h2wrp3qvs0fjcro
bend-silver-short graphic ink strange black-and-white contrasty =mij1x4mgddjeg9f
bend-ink-line ink drawing moody black-and-white dark =bij2r2qjccbodfi
bend-woodcut ink drawing graphic black-and-white dark contrasty =dhj2v3oqccdmcek
# bent negative
vbend-silver blue ghostly strange cold faded =kgg5mbg57ciguxh
vbend-night ghostly scary strange bright =sdk8mgc5b6oezeh
vbend-negative ghostly strange bright soft =qlm9gm75iikhzzg
bend-solar trippy strange scary warm vivid =jkofkcnfiekjwsn
bend-dark-slide blue ghostly scary cold bright =oih8s9mh6bdczzh
bend-litho painting drawing strange faded =ljk7nboecdffssg
bend-reef green trippy underwater vivid =nammjlxqf0kmyz7
# bent sync
vbend-melt melting glitch strange =mmn9p9b5kknhiih
vbend-hooks glitch 80s television =nml9q8asiklegke
vbend-slip glitch melting television warm bright =pkn9pca5kgpgnfi
vbend-roll glitch television 70s =llm7q6czghfiuvg
vbend-torn glitch trippy party vivid bright soft =pmndji9qkkoejmf
vbend-burst glitch television rainbow =mmmbp9jukkmggjg
vbend-humbars glitch television quiet =mlm7nbbxiilhllg
vbend-blinds glitch graphic party cold bright contrasty =snj8uabzfkn6gl9
vbend-wobble melting fun strange warm =mmnbq7btmkniijh
vbend-water underwater melting dreamy cold =nkf9q9bx9hn9blp
vbend-rerecord glitch lo-fi 80s =lmnal9kolkmjjkj
vbend-seasick melting glitch 80s warm =lkn9m8etlhmllhl
bend-lean glitch strange pink cold =lohanag9ale9gt3
bend-late-pages glitch lo-fi damaged =lmm9n9hwjjkiiif
bend-loose-joint glitch trippy rainbow =ikmco8jqjhilflh
bend-overflow glow glitch dreamy bright =sll7mlf8iipclig
# bent feedback
vbend-window trippy ghostly dreamy warm =jmoci895mklmkmk
vbend-split ghostly strange trippy bright contrasty soft =pcnct48ui5qox3y
vbend-trails dreamy ghostly fast warm soft =kln9ja45lilmkjj
vbend-tunnel tunnel trippy dreamy soft =kjn9ia65kgmnnhl
vbend-comet dreamy fast glow soft =inmbha55kmjkgog
vbend-ghosts ghostly television lo-fi faded =mlm7p8j5iilhhfg
vbend-sing rainbow glitch television cold =mlj9keh5ehjbfkk
bend-echo ghostly trippy fun bright =plncocickiogjfe
# bent mirror
bend-two-up mosaic trippy fun vivid =gimem8oghefoouf
bend-kaleido mirror trippy fun =jnnbn9g9jkhjmoe
bend-checker mosaic glitch trippy vivid =gjmfm7mgiehndqj
bend-shutters mosaic glitch graphic =lmm9o9i9jjkjhif
bend-folded-paper mirror strange quiet cold faded bright =thi6gnb89aj6qma
# bent chaos
bend-curtain red scary melting warm vivid dark =9yolb2o9it0js9f
bend-melt purple melting trippy cold vivid dark =fsggi9nc9qbllbg
bend-acid-rain green scary rain melting vivid dark =b6tkp4sao09l9qw
bend-midnight blue night glitch melting cold dark =8jfan1ky6fao7ja
bend-weather glitch television trippy cold dark =cjj8k1qzcfcojmh
bend-lost-sync pink glitch trippy vivid dark =dthie7nz9s9mpak
bend-loom graphic trippy strange cold bright =snhacvtwbik6lml
bend-sunset-weave orange pink trippy graphic vivid bright =ruij6vwzcqf5vfh
bend-low-tide green melting night dark =bflap1k8d8bro8s
# bent camera
cctv-plain security street sad lonely faded lo-fi
cctv-infrared security night black-and-white scary crime screen
cctv-rings rainbow trippy security vivid tunnel
cctv-bluewall pink blue trippy security vivid thermal
cctv-redlime red green trippy security vivid thermal
cctv-violet purple blue trippy security vivid thermal
cctv-acid green orange trippy security vivid
cctv-amber orange graphic ghostly moody grainy night
cctv-steel blue glitch melting graphic
cctv-prism rainbow glitch melting ghostly security
cctv-topbits glitch strange security trippy
cctv-woven graphic strange security glitch
cctv-backdoor green night scary security lonely
cctv-furnace orange night party security screen warm thermal
cctv-lilacfog purple dreamy glow security quiet soft
cctv-latebus dreamy 3d ghostly security
cctv-bluescrap glitch lo-fi blue security damaged
cctv-echoes ghostly dreamy glow soft quiet
cctv-stripes rainbow trippy graphic security vivid fun
cctv-spill rainbow melting trippy security glitch
# bent compact
cctv-idol neon trippy people portrait graphic rainbow
cctv-threads graphic strange glitch melting 2000s
cctv-cloud rainbow graphic neon trippy grainy
cctv-streaks red pink melting glitch painting grainy
cctv-sweets pink graphic painting fun
cctv-purple purple graphic screen night
cctv-inkfield strange painting moody yellow
cctv-melted blue purple melting trippy
cctv-ember orange moody graphic sunset warm grainy thermal
cctv-roseview pink dreamy romantic sunset glow soft
cctv-lakeside blue dreamy night underwater calm soft
cctv-satin pink dreamy strange glamour
cctv-opal rainbow dreamy calm summer
cctv-crossed fun strange painting 2000s
cctv-tickets drawing ink graphic black-and-white
cctv-plans blue drawing graphic calm
cctv-limepress green graphic fun party
cctv-boneyard drawing ink graphic ghostly dark
cctv-goldgrid graphic screen lo-fi strange 2000s
`;
  // Everyday words that mean one or more of the tags.
  const WORDS = `
warm: warm, golden gold sunny honey amber cosy: warm cosy, hot: warm orange red
cold: cold, cool chilly icy frozen freezing: cold winter blue, frosty: winter snow cold
bright: bright, light airy sunlit: bright, overexposed: bright, dark: dark, dim shadowy black gloomy: dark moody
vivid: vivid, colourful saturated punchy bold loud rich: vivid, pop: vivid fun
faded: faded, pale washed muted pastel desaturated dull bleached: faded gentle, pastels: pink dreamy faded
contrasty: contrasty, contrast hard harsh strong: contrasty, gentle: gentle calm, flat low milky: gentle faded
soft: soft, blurry blurred hazy haze foggy fuzzy smooth unsharp out-of-focus: soft dreamy, focus: crisp soft
crisp: crisp, sharp detailed clear: crisp clean, grainy: grainy, grain noise noisy rough sandy speckled: grainy gritty
bw b&w black-and-white blackwhite monochrome mono grey gray greyscale silver: black-and-white
dreamy: dreamy, dream dreams ethereal magical magic heavenly angelic fantasy fairytale floaty: dreamy glow
romantic: romantic, love date tender valentine intimate kiss: romantic dreamy, wedding: wedding romantic, bride marriage bridal: wedding romantic
nostalgic: nostalgic, nostalgia memory memories retro vintage throwback childhood: nostalgic old, old: old nostalgic, antique ancient victorian historic: early old, aged: old faded damaged
sad: sad, melancholy lonely blue-mood heartbreak crying breakup miss: sad lonely quiet, quiet: quiet calm, peaceful relaxed serene chill relaxing: calm quiet dreamy
happy: fun summer, joyful cheerful smile: fun party, fun: fun, funny silly playful goofy cute: fun toy
scary: scary, horror creepy spooky haunted haunting eerie halloween nightmare monster evil ghost ghosts: scary haunted ghostly, tense thriller: scary crime moody
moody: moody, mood atmospheric dramatic drama mysterious: moody dark
night: night, nighttime midnight evening late dark-out moon: night evening, dusk twilight: evening night sunset, sunset: sunset, sunrise dawn golden-hour: sunset warm
day: day, daylight daytime outdoor outdoors outside sun noon: day summer, indoor: indoor, indoors inside home room lamp house: indoor cosy
summer: summer, vacation holidays hot-day: summer holiday beach, holiday: holiday travel, trip roadtrip journey tourist abroad: travel holiday, winter: winter, christmas xmas snowy: winter snow cosy, snow: snow winter
autumn fall october: warm orange nostalgic, spring: flowers bright, beach: beach, sea ocean seaside coast sand waves surf: beach summer, pool swimming water underwater wet: underwater beach blue
rain: rain, rainy storm wet-day: rain sad blue, sky clouds: rainbow day travel, nature: nature, landscape forest garden trees plants mountain mountains leaves: nature, flower: flowers, flowers: flowers nature
party: party concert, club dance dancing disco rave birthday drinks friends clubbing: party concert flash, concert: concert, gig band music show live festival stage: concert stage, neon: neon, signs sign: neon night
flash: flash, city: city street, urban downtown buildings town: city street, street: street city, skate skateboard: street fisheye
skin: skin, face faces portrait portraits person people selfie beauty girl boy model: skin people portrait selfie, fashion: fashion glamour, glamorous magazine editorial: fashion glamour
family: family, kids children baby mum dad: family home-movie, pet cat dog animal animals food: everyday crisp warm, everyday: everyday, normal natural simple plain realistic real neutral: everyday clean, clean: clean, professional modern: clean crisp
cinematic: cinema, cinema: cinema, movie movies film-still hollywood: cinema, documentary: documentary news, news: news, reporter journalism: news documentary, tv telly television broadcast: television
super8 8mm: home-movie, homemovie homevideo home-movie camcorder: home-movie, holes sprockets border frame: strip frame
1900s 1910s 1920s 20s victorian: early old, 30s 1930s 40s 1940s: 30s 50s old, 50s 1950s fifties: 50s, 60s 1960s sixties: 60s, 70s 1970s seventies: 70s, 80s 1980s eighties: 80s, 90s 1990s nineties: 90s, 00s 2000s y2k noughties millennium: 2000s
hippie hippy: 70s 60s trippy, vaporwave synthwave cyberpunk: neon purple pink 80s, grunge punk: gritty 90s contrasty, goth gothic: dark black-and-white scary, indie: grainy nostalgic soft
trippy: trippy, psychedelic lsd acid surreal weird crazy hallucination dizzy drunk: trippy strange melting, strange: strange, odd unusual alien: strange, different: strange
glitch: glitch, glitchy glitches corrupted broken bug error static interference: glitch damaged, damaged: damaged, scratched dirty worn dusty dust ruined destroyed trashed: damaged old, scratches: damaged home-movie
lofi lo-fi: lo-fi, cheap crappy bad lowres low-quality pixel pixels pixelated blocky: lo-fi toy, phone: phone, mobile cellphone: phone, webcam: webcam, computer screen monitor: screen webcam, cctv surveillance spy security: security, crime noir detective: crime moody
glow: glow, glowing halation halo bloom shine shiny: glow, light-leak lightleak leaks flare flares: leak, leak: leak
drawing: drawing, sketch comic cartoon illustration poster print: drawing graphic ink, painting: painting, paint painterly art arty artistic watercolour: painting graphic, graphic: graphic
melting: melting, liquid wavy wobbly drip dripping warped: melting, tunnel: tunnel, spiral: tunnel trippy, kaleidoscope symmetry mirrored: mirror, mirror: mirror, tiles grid mosaic: mosaic, 3d anaglyph: 3d
rainbow: rainbow, multicolour: rainbow, red: red, orange: orange, yellow: yellow, green: green, blue: blue, purple violet lilac lavender mauve: purple, pink rose magenta: pink, brown sepia: sepia, teal turquoise cyan aqua: blue underwater, infrared ir: green pink nature
disposable: disposable, throwaway single-use one-time-use point-and-shoot pointandshoot fixed-focus click snapshot snapshots snaps: disposable, point shoot: disposable, plastic: plastic, drugstore chemist pharmacy minilab lab: disposable 90s, waterproof snorkel: underwater disposable, sunrays rays ray sunbeam sunbeams: leak glow sunset, friends: friends party
fast: fast, motion movement speed action: fast, toy: toy, calm: calm, underground: gritty concert, war military army: war green, space planet: strange glow, 1980: 80s, video: television home-movie
`;
  // What people reach for first, offered as keys before anything is typed.
  const feelings = ['warm', 'cold', 'dreamy', 'nostalgic', 'night', 'party', 'summer', 'skin', 'romantic', 'moody', 'sad', 'scary', 'black and white', 'grainy', 'neon', 'glitch', 'trippy', '70s', '80s', '90s', '2000s'];
  const cats = { film: 'film', emul: 'film', tape: 'tape', digi: 'digi', bend: 'bent', vbend: 'bent', cctv: 'bent', bent: 'bent' }, catNames = { film: 'Film', tape: 'Tape', digi: 'Digital', bent: 'Bent' }, benches = { film: 'Quick', emul: 'Crystal', bend: 'Digital board', vbend: 'Analog board', cctv: 'Security camera', chain: 'Chain' };
  // The tags that were measured: which sign they lean on, and where a good example lies. Somebody who asks for warm means
  // golden light, not a picture that is orange all over, so the best place is seldom the far end.
  const measured = { warm: [2, .76], cold: [2, .32], bright: [0, .78], dark: [0, .28], vivid: [3, .43], faded: [3, .16], contrasty: [4, .97], gentle: [4, .53], soft: [6, .14], crisp: [6, .57], grainy: [7, .55], 'black-and-white': [3, 0] };

  const book = new Map(), at = new Map(); { let cat = '', shelf = '';
    for (const line of LINES.split('\n')) { const t = line.trim(); if (!t) continue; if (t[0] === '#') { [, cat, shelf] = t.split(/\s+/); continue; }
      const w = t.split(/\s+/), id = w.shift(), v = w.length && w[w.length - 1][0] === '=' ? [...w.pop().slice(1)].map(c => parseInt(c, 36) / 35) : null; book.set(id, { cat, shelf, tags: w, sign: v }); at.set(id, at.size); } }
  const plainWord = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/(\w)color/g, '$1colour').replace(/\bcolor/g, 'colour').replace(/black\s*(and|&|n)\s*white|\bb\s*[&+/]\s*w\b/g, 'black-and-white').replace(/lo[\s-]?fi\b/g, 'lo-fi').replace(/home[\s-](movie|video)s?/g, 'home-movie').replace(/light[\s-]leaks?/g, 'leak').replace(/golden[\s-]hour/g, 'golden-hour').replace(/super[\s-]8/g, 'super8').replace(/\b8[\s-]mm\b/g, '8mm').replace(/\bdate[\s-]stamp/g, 'date-stamp').replace(/['\u2019]s?\b/g, '');
  const split = t => plainWord(t).split(/[^a-z0-9-]+/).map(w => w.replace(/^-+|-+$/g, '')).filter(Boolean);
  const words = new Map(); // everyday word -> [[tag, how close], ...]
  for (const group of WORDS.split(/[,\n]/)) { const [a, b] = group.split(':'); if (!a.trim()) continue; const from = split(a), to = b ? b.trim().split(/\s+/) : from; for (const w of from) { const l = words.get(w) || []; to.forEach((t, i) => { if (!l.some(x => x[0] === t)) l.push([t, Math.max(.5, 1 - i * .18)]); }); words.set(w, l); } }

  const cat = look => cats[look.family === 'chain' ? look.home || (look.params && look.params.steps && look.params.steps.length ? look.params.steps[look.params.steps.length - 1].family : 'film') : look.family] || 'film';
  // Shelf, tags and category of any look. `known` is false when the look has no entry of its own to go by.
  function of(look) {
    const own = book.get(look.id) || (look.from && book.get(look.from)); if (own && own.cat === cat(look)) return { cat: own.cat, shelf: own.shelf, tags: own.tags, sign: own.sign, known: true };
    const c = cat(look), steps = (look.family === 'chain' && look.params && look.params.steps) || []; if (!steps.length) return { cat: c, shelf: shelves[c][0].key, tags: [], sign: null, known: false };
    // A copy feels like all its machines, the last one most. Black and white anywhere leaves nothing coloured to say, unless a later step paints.
    const parts = steps.map(s => book.get(s.id)).filter(Boolean).reverse(), tags = []; for (let i = 0; i < 8 && tags.length < 7; i++) for (const p of parts) { const t = p.tags[i]; if (t && !tags.includes(t) && tags.length < 7 && !measured[t]) tags.push(t); }
    if (parts.some(p => p.tags.includes('black-and-white')) && !parts.some(p => p.cat === 'bent')) tags.push('black-and-white'); if (!tags.includes('lo-fi') && tags.length < 8) tags.push('lo-fi');
    const signs = parts.map(p => p.sign).filter(Boolean); return { cat: c, shelf: 'copies', tags, sign: signs.length ? signs[0].map((v, i) => signs.reduce((t, s) => t + s[i], 0) / signs.length) : null, known: parts.length > 0 };
  }

  // ---- finding ----
  const formatOf = l => { const E = IC.engines[l.family], c = E && (E.controls || []).find(c => c.key === 'format' && c.options), o = c && c.options.find(o => o[0] === (l.params && l.params.format === undefined ? c.def : l.params.format)); return o ? o[1] : ''; };
  const pages = new Map(), page = l => { // the words of one look, by where they stand; made once
    const k = l.id + '|' + l.name, was = pages.get(k); if (was) return was; if (pages.size > 3000) pages.clear();
    const o = of(l), sh = shelves[o.cat].find(x => x.key === o.shelf), p = { o, name: split(l.name), tags: o.tags, place: [[sh ? sh.label : '', 6], [formatOf(l), 5], [benches[l.family] || '', 4.5], [catNames[o.cat], 4]].map(([t, v]) => [t, v, split(t).filter(w => w !== 'and')]), blurb: split(l.blurb || '').filter(w => w.length > 2) }; pages.set(k, p); return p; };
  // Letters to change, drop, add or swap to get from a to b, given up beyond `max`.
  function apart(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return 9; let p2 = [], p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const r = [i]; let low = i; for (let j = 1; j <= b.length; j++) { let v = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1); r[j] = v; low = Math.min(low, v); } if (low > max) return 9; p2 = p; p = r; } return p[b.length];
  }
  const SMALL = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'in', 'on', 'at', 'with', 'for', 'my', 'me', 'i', 'is', 'it', 'to', 'look', 'looks', 'like', 'something', 'some', 'very', 'more', 'really', 'picture', 'pictures', 'photo', 'photos', 'vibe', 'vibes', 'feeling', 'style', 'effect', 'filter']);
  // Best first: [{look, score, why}]. `why` says in a few words what matched. The list also has `.read`, the words as understood,
  // when a typo was put right. Looks that match every word come first; if none do, the closest ones are given.
  function search(text, looks) {
    let q = split(text).slice(0, 8); const main = q.filter(w => !SMALL.has(w)); if (main.length) q = main; if (!q.length) return []; const pgs = looks.map(page), out = []; let fixed = false;
    const all = new Set(words.keys()); for (const p of pgs) { for (const w of p.name) all.add(w); for (const w of p.tags) all.add(w); for (const x of p.place) for (const w of x[2]) all.add(w); }
    q = q.map((w, i) => { if (all.has(w)) return w; for (const x of all) if (x.startsWith(w) && (i === q.length - 1 || w.length > 3)) return w; if (pgs.some(p => p.blurb.includes(w))) return w; if (w.endsWith('s') && all.has(w.slice(0, -1))) return w.slice(0, -1); if (w.length < 4) return w;
      const max = w.length > 6 ? 2 : 1; let best = null, d = max + 1; for (const x of all) { if (x.length < 3) continue; const e = apart(w, x, max) + (x[0] !== w[0] ? .5 : 0) - (words.has(x) ? .1 : 0); if (e < d) { d = e; best = x; } } if (best) { fixed = true; return best; } return w; });
    pgs.forEach((p, n) => {
      let score = 0, hits = 0; const why = [], o = p.o, strong = t => { const m = measured[t]; return m && o.sign ? 2.5 * Math.max(0, 1 - 2.5 * Math.abs(o.sign[m[0]] - m[1])) : Math.max(0, 1.6 - .4 * p.tags.indexOf(t)); };
      for (const w of q) { let s = 0, y = ''; const take = (v, t) => { if (v > s) { s = v; y = t; } }; // how well this word fits, and what to call it
        if (p.name.includes(w)) take(12, 'name'); else if (w.length > 1 && p.name.some(x => x.startsWith(w))) take(8, 'name');
        for (const [t, near] of words.get(w) || []) if (p.tags.includes(t)) take(7.5 * near + strong(t), t); if (p.tags.includes(w)) take(9 + strong(w), w);
        if (w.length > 2) { for (const t of p.tags) if (t.startsWith(w)) take(6 + strong(t) / 2, t); if (!s && !words.has(w)) for (const [k, l] of words) if (k.startsWith(w)) for (const [t, near] of l) if (p.tags.includes(t)) take(4 * near, t); }
        for (const [t, v, l] of p.place) if (l.includes(w)) take(v, t); else if (w.length > 2 && l.some(x => x.startsWith(w))) take(v - 1.5, t);
        if (p.blurb.includes(w)) take(4, `\u201c${w}\u201d`); else if (w.length > 3 && p.blurb.some(x => x.startsWith(w))) take(2.5, `\u201c${p.blurb.find(x => x.startsWith(w))}\u201d`);
        if (s) { hits++; score += s; if (!why.includes(y)) why.push(y); } }
      if (split(looks[n].name).join(' ').includes(q.join(' ')) && q.length > 1) score += 10; if (hits) out.push({ look: looks[n], score, hits, why: (why.length > 1 ? why.filter(t => t !== 'name') : why).map(t => t.replace(/^black-and-white$/, 'black and white').replace(/^(lo-fi)$|-/g, (m, a) => a || ' ')).join(', ') }); });
    const top = out.reduce((m, r) => Math.max(m, r.hits), 0), list = out.filter(r => r.hits === top).sort((a, b) => b.score - a.score || (at.get(a.look.id) ?? 1e4) - (at.get(b.look.id) ?? 1e4)); if (fixed) list.read = q.join(' ').replace(/-/g, ' '); return list;
  }
  // The n nearest looks by measured picture and by tags, the closest first. Every look of one kind lies near the others, so
  // after a few from one category the next ones have to be closer to count.
  function like(look, looks, n = 12) {
    const me = of(look), pool = []; for (const l of looks) { if (l.id === look.id) continue; const o = of(l); let d = .75; if (me.sign && o.sign) { d = 0; for (let i = 0; i < 15; i++) d += (i < 8 ? 1 : .8) * (me.sign[i] - o.sign[i]) ** 2; d = Math.sqrt(d / 13.6) * 4.5; } else if (o.cat === me.cat && o.shelf === me.shelf) d = .45;
      const both = me.tags.filter(t => o.tags.includes(t)).length, J = both / (me.tags.length + o.tags.length - both || 1); pool.push({ l, c: o.cat, d: d * (1 - .3 * J) + .75 * (1 - Math.sqrt(J)) }); }
    const out = [], count = {}; while (out.length < n && pool.length) { let b = 0, bd = 1e9; pool.forEach((p, i) => { const v = p.d * (1 + .12 * (count[p.c] || 0)); if (v < bd) { bd = v; b = i; } }); const [p] = pool.splice(b, 1); count[p.c] = (count[p.c] || 0) + 1; out.push(p.l); } return out;
  }
  const say = t => t === 'lo-fi' || t === '3d' ? t : t.replace(/-/g, ' '); // a tag as it is shown
  return { shelves, feelings, category: cat, of, search, like, say, ids: () => [...book.keys()], measured: Object.keys(measured) };
})();
if (typeof module !== 'undefined') module.exports = IC.Library;
