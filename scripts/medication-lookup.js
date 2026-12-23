// Finds brand names and the classification for a generic medication name.
// Common medications come from the list below, grouped by classification.
// Anything else is looked up in RxNorm, the National Library of Medicine's
// free drug name service.
window.medicationLookup = (function () {
  const COMMON = `
# ace-inhibitors
lisinopril: Prinivil, Zestril
enalapril: Vasotec
captopril: Capoten
ramipril: Altace
benazepril: Lotensin
quinapril: Accupril
fosinopril: Monopril

# angiotensin-ii-receptor-blockers-arbs
losartan: Cozaar
valsartan: Diovan
irbesartan: Avapro
candesartan: Atacand
olmesartan: Benicar
telmisartan: Micardis
sacubitril/valsartan: Entresto

# beta-blockers
metoprolol: Lopressor, Toprol-XL
metoprolol tartrate: Lopressor
metoprolol succinate: Toprol-XL
atenolol: Tenormin
propranolol: Inderal
carvedilol: Coreg
labetalol: Trandate
bisoprolol: Zebeta
nadolol: Corgard
esmolol: Brevibloc
nebivolol: Bystolic

# antidysrhythmics
sotalol: Betapace
adenosine: Adenocard
amiodarone: Pacerone
flecainide: Tambocor
propafenone: Rythmol
dofetilide: Tikosyn

# calcium-channel-blockers
amlodipine: Norvasc
nifedipine: Procardia, Adalat
diltiazem: Cardizem
verapamil: Calan
nicardipine: Cardene
felodipine: Plendil

# alpha-blockers
prazosin: Minipress
doxazosin: Cardura
terazosin: Hytrin

# centrally-acting-alpha-2-agonists
clonidine: Catapres
guanfacine: Tenex, Intuniv
methyldopa: Aldomet

# vasodilators
hydralazine: Apresoline
minoxidil: Loniten
nitroprusside: Nitropress

# nitrates
nitroglycerin: Nitrostat
isosorbide mononitrate: Imdur
isosorbide dinitrate: Isordil

# cardiac-glycosides
digoxin: Lanoxin

# lipid-lowering-agents
atorvastatin: Lipitor
rosuvastatin: Crestor
simvastatin: Zocor
pravastatin: Pravachol
lovastatin: Mevacor
ezetimibe: Zetia
gemfibrozil: Lopid
fenofibrate: Tricor
niacin: Niaspan
cholestyramine: Questran
colesevelam: Welchol
evolocumab: Repatha
alirocumab: Praluent

# vasopressors-and-inotropes
norepinephrine: Levophed
epinephrine: Adrenalin, EpiPen
vasopressin: Vasostrict

# loop-diuretics
furosemide: Lasix
bumetanide: Bumex
torsemide: Demadex

# thiazide-diuretics
hydrochlorothiazide: Microzide
chlorthalidone: Thalitone
metolazone: Zaroxolyn

# potassium-sparing-diuretics
spironolactone: Aldactone
eplerenone: Inspra
triamterene: Dyrenium
amiloride: Midamor

# osmotic-diuretics
mannitol: Osmitrol

# anticoagulants
warfarin: Coumadin, Jantoven
enoxaparin: Lovenox
dalteparin: Fragmin
fondaparinux: Arixtra
apixaban: Eliquis
rivaroxaban: Xarelto
dabigatran: Pradaxa
argatroban: Acova
bivalirudin: Angiomax

# antiplatelets
clopidogrel: Plavix
prasugrel: Effient
ticagrelor: Brilinta
cilostazol: Pletal

# thrombolytics
alteplase: Activase
tenecteplase: TNKase

# antianemics
epoetin alfa: Epogen, Procrit
darbepoetin alfa: Aranesp
iron dextran: INFeD
iron sucrose: Venofer
ferrous sulfate: Feosol
cyanocobalamin: Nascobal

# bronchodilators
albuterol: Ventolin, ProAir, Proventil
levalbuterol: Xopenex
salmeterol: Serevent
ipratropium: Atrovent
tiotropium: Spiriva
ipratropium/albuterol: Combivent, DuoNeb
theophylline: Theo-24
terbutaline: Brethine

# inhaled-corticosteroids
fluticasone: Flovent, Flonase
budesonide: Pulmicort
beclomethasone: Qvar
mometasone: Nasonex, Asmanex
fluticasone/salmeterol: Advair
budesonide/formoterol: Symbicort

# leukotriene-modifiers
montelukast: Singulair
zafirlukast: Accolate

# antihistamines
diphenhydramine: Benadryl
loratadine: Claritin
cetirizine: Zyrtec
fexofenadine: Allegra
desloratadine: Clarinex
hydroxyzine: Vistaril, Atarax

# decongestants
pseudoephedrine: Sudafed
oxymetazoline: Afrin
phenylephrine: Neo-Synephrine

# antitussives
benzonatate: Tessalon
dextromethorphan: Delsym

# expectorants
guaifenesin: Mucinex

# mucolytics
acetylcysteine: Mucomyst, Acetadote

# anticonvulsants
phenytoin: Dilantin
fosphenytoin: Cerebyx
carbamazepine: Tegretol
valproic acid: Depakene
divalproex: Depakote
valproate: Depacon
levetiracetam: Keppra
lamotrigine: Lamictal
topiramate: Topamax
gabapentin: Neurontin
pregabalin: Lyrica
oxcarbazepine: Trileptal
lacosamide: Vimpat
phenobarbital: Luminal
ethosuximide: Zarontin
zonisamide: Zonegran

# antiparkinson-agents
carbidopa/levodopa: Sinemet
levodopa/carbidopa: Sinemet
pramipexole: Mirapex
ropinirole: Requip
selegiline: Eldepryl
rasagiline: Azilect
entacapone: Comtan
benztropine: Cogentin
amantadine: Symmetrel

# alzheimers-disease-agents
donepezil: Aricept
rivastigmine: Exelon
galantamine: Razadyne
memantine: Namenda

# antimigraine-agents
sumatriptan: Imitrex
rizatriptan: Maxalt
zolmitriptan: Zomig
erenumab: Aimovig

# myasthenia-gravis-agents
pyridostigmine: Mestinon
neostigmine: Bloxiverz
edrophonium: Enlon

# multiple-sclerosis-agents
interferon beta-1a: Avonex, Rebif
glatiramer: Copaxone
fingolimod: Gilenya

# antidepressants
fluoxetine: Prozac
sertraline: Zoloft
paroxetine: Paxil
citalopram: Celexa
escitalopram: Lexapro
fluvoxamine: Luvox
venlafaxine: Effexor
desvenlafaxine: Pristiq
duloxetine: Cymbalta
bupropion: Wellbutrin, Zyban
mirtazapine: Remeron
trazodone: Desyrel
vilazodone: Viibryd
vortioxetine: Trintellix
amitriptyline: Elavil
nortriptyline: Pamelor
imipramine: Tofranil
doxepin: Sinequan
clomipramine: Anafranil
phenelzine: Nardil
tranylcypromine: Parnate
isocarboxazid: Marplan
esketamine: Spravato

# antipsychotics
haloperidol: Haldol
chlorpromazine: Thorazine
fluphenazine: Prolixin
risperidone: Risperdal
olanzapine: Zyprexa
quetiapine: Seroquel
aripiprazole: Abilify
ziprasidone: Geodon
clozapine: Clozaril
paliperidone: Invega
lurasidone: Latuda

# mood-stabilizers
lithium: Lithobid, Eskalith
lithium carbonate: Lithobid, Eskalith

# antianxiety-agents
lorazepam: Ativan
diazepam: Valium
alprazolam: Xanax
clonazepam: Klonopin
chlordiazepoxide: Librium
buspirone: BuSpar

# sedative-hypnotics
midazolam: Versed
zolpidem: Ambien
eszopiclone: Lunesta
zaleplon: Sonata
temazepam: Restoril
ramelteon: Rozerem
suvorexant: Belsomra
dexmedetomidine: Precedex

# cns-stimulants
methylphenidate: Ritalin, Concerta
dextroamphetamine: Dexedrine
amphetamine/dextroamphetamine: Adderall
lisdexamfetamine: Vyvanse
modafinil: Provigil

# substance-use-disorder-agents
disulfiram: Antabuse
acamprosate: Campral
naltrexone: Vivitrol, ReVia
buprenorphine: Subutex, Sublocade
buprenorphine/naloxone: Suboxone
methadone: Dolophine
varenicline: Chantix

# opioid-analgesics
morphine: MS Contin
hydromorphone: Dilaudid
fentanyl: Sublimaze, Duragesic
oxycodone: OxyContin, Roxicodone
oxycodone/acetaminophen: Percocet
hydrocodone/acetaminophen: Norco, Vicodin
meperidine: Demerol
tramadol: Ultram

# nonopioid-analgesics
acetaminophen: Tylenol

# nsaids
ibuprofen: Advil, Motrin
naproxen: Aleve, Naprosyn
ketorolac: Toradol
celecoxib: Celebrex
meloxicam: Mobic
diclofenac: Voltaren
indomethacin: Indocin

# local-anesthetics
lidocaine: Xylocaine
bupivacaine: Marcaine

# general-anesthetics
propofol: Diprivan
ketamine: Ketalar
etomidate: Amidate

# skeletal-muscle-relaxants
succinylcholine: Anectine, Quelicin
rocuronium: Zemuron
dantrolene: Dantrium
cyclobenzaprine: Flexeril
baclofen: Lioresal
methocarbamol: Robaxin
tizanidine: Zanaflex
carisoprodol: Soma
metaxalone: Skelaxin

# antigout-agents
allopurinol: Zyloprim
febuxostat: Uloric
colchicine: Colcrys

# antirheumatics-dmards
methotrexate: Trexall
hydroxychloroquine: Plaquenil
leflunomide: Arava
sulfasalazine: Azulfidine
adalimumab: Humira
etanercept: Enbrel
infliximab: Remicade

# osteoporosis-agents
alendronate: Fosamax
risedronate: Actonel
ibandronate: Boniva
zoledronic acid: Reclast, Zometa
raloxifene: Evista
denosumab: Prolia
teriparatide: Forteo
calcitonin: Miacalcin
calcitonin salmon: Miacalcin

# antibiotics
amoxicillin: Amoxil
amoxicillin/clavulanate: Augmentin
piperacillin/tazobactam: Zosyn
ampicillin/sulbactam: Unasyn
cephalexin: Keflex
cefazolin: Ancef
cefuroxime: Ceftin
ceftriaxone: Rocephin
cefepime: Maxipime
azithromycin: Zithromax
clarithromycin: Biaxin
erythromycin: Ery-Tab
ciprofloxacin: Cipro
levofloxacin: Levaquin
moxifloxacin: Avelox
doxycycline: Vibramycin
minocycline: Minocin
tetracycline: Sumycin
gentamicin: Garamycin
tobramycin: Nebcin
vancomycin: Vancocin
clindamycin: Cleocin
linezolid: Zyvox
metronidazole: Flagyl
trimethoprim/sulfamethoxazole: Bactrim, Septra
sulfamethoxazole/trimethoprim: Bactrim, Septra
nitrofurantoin: Macrobid, Macrodantin
meropenem: Merrem
imipenem/cilastatin: Primaxin
daptomycin: Cubicin

# antituberculars
isoniazid: Nydrazid
rifampin: Rifadin
ethambutol: Myambutol

# antifungals
fluconazole: Diflucan
ketoconazole: Nizoral
amphotericin b: Fungizone
nystatin: Mycostatin
terbinafine: Lamisil
voriconazole: Vfend
clotrimazole: Lotrimin

# antivirals
acyclovir: Zovirax
valacyclovir: Valtrex
famciclovir: Famvir
ganciclovir: Cytovene
oseltamivir: Tamiflu
remdesivir: Veklury

# antiretrovirals-hiv
zidovudine: Retrovir
lamivudine: Epivir
tenofovir: Viread
efavirenz: Sustiva
raltegravir: Isentress
dolutegravir: Tivicay
emtricitabine/tenofovir: Truvada

# antiparasitics
ivermectin: Stromectol
albendazole: Albenza
permethrin: Nix, Elimite

# insulins
insulin lispro: Humalog
insulin aspart: NovoLog
insulin glulisine: Apidra
regular insulin: Humulin R, Novolin R
insulin regular: Humulin R, Novolin R
nph insulin: Humulin N, Novolin N
insulin nph: Humulin N, Novolin N
insulin glargine: Lantus
insulin detemir: Levemir
insulin degludec: Tresiba

# oral-antidiabetics
metformin: Glucophage
glipizide: Glucotrol
glyburide: DiaBeta, Glynase
glimepiride: Amaryl
pioglitazone: Actos
sitagliptin: Januvia
linagliptin: Tradjenta
empagliflozin: Jardiance
canagliflozin: Invokana
dapagliflozin: Farxiga
acarbose: Precose
repaglinide: Prandin

# glp-1-receptor-agonists
liraglutide: Victoza, Saxenda
semaglutide: Ozempic, Wegovy, Rybelsus
dulaglutide: Trulicity
exenatide: Byetta
tirzepatide: Mounjaro, Zepbound

# thyroid-hormones
levothyroxine: Synthroid, Levoxyl
liothyronine: Cytomel

# antithyroid-agents
methimazole: Tapazole

# systemic-corticosteroids
prednisone: Deltasone
prednisolone: Orapred
methylprednisolone: Medrol, Solu-Medrol
hydrocortisone: Cortef, Solu-Cortef
dexamethasone: Decadron
fludrocortisone: Florinef
betamethasone: Celestone

# pituitary-hormones
desmopressin: DDAVP
somatropin: Genotropin, Humatrope

# antacids
calcium carbonate: Tums
aluminum hydroxide: Amphojel
magnesium hydroxide: Milk of Magnesia

# h2-receptor-blockers
famotidine: Pepcid
cimetidine: Tagamet
ranitidine: Zantac
nizatidine: Axid

# proton-pump-inhibitors
omeprazole: Prilosec
esomeprazole: Nexium
pantoprazole: Protonix
lansoprazole: Prevacid
rabeprazole: Aciphex
dexlansoprazole: Dexilant

# mucosal-protectants
sucralfate: Carafate
misoprostol: Cytotec

# antiemetics
ondansetron: Zofran
metoclopramide: Reglan
promethazine: Phenergan
prochlorperazine: Compazine
granisetron: Kytril
aprepitant: Emend
scopolamine: Transderm Scop
meclizine: Antivert
trimethobenzamide: Tigan
dronabinol: Marinol

# laxatives
docusate: Colace
docusate sodium: Colace
bisacodyl: Dulcolax
senna: Senokot
psyllium: Metamucil
polyethylene glycol: MiraLAX
polyethylene glycol 3350: MiraLAX
lactulose: Enulose
lubiprostone: Amitiza
linaclotide: Linzess

# antidiarrheals
loperamide: Imodium
diphenoxylate/atropine: Lomotil
bismuth subsalicylate: Pepto-Bismol

# urinary-antispasmodics
oxybutynin: Ditropan
tolterodine: Detrol
solifenacin: Vesicare
mirabegron: Myrbetriq

# bph-agents
tamsulosin: Flomax
finasteride: Proscar, Propecia
dutasteride: Avodart
alfuzosin: Uroxatral

# erectile-dysfunction-agents
sildenafil: Viagra, Revatio
tadalafil: Cialis
vardenafil: Levitra

# contraceptives
medroxyprogesterone: Depo-Provera, Provera
levonorgestrel: Plan B, Mirena
etonogestrel: Nexplanon

# estrogens-and-progestins
conjugated estrogens: Premarin
estradiol: Estrace

# androgens
testosterone: AndroGel

# uterotonics
oxytocin: Pitocin
methylergonovine: Methergine
carboprost: Hemabate
dinoprostone: Cervidil

# immunosuppressants
cyclosporine: Sandimmune, Neoral
tacrolimus: Prograf
mycophenolate: CellCept
azathioprine: Imuran
sirolimus: Rapamune

# antineoplastics
rituximab: Rituxan
cyclophosphamide: Cytoxan
doxorubicin: Adriamycin
vincristine: Oncovin
cisplatin: Platinol
paclitaxel: Taxol
tamoxifen: Nolvadex
anastrozole: Arimidex
leuprolide: Lupron
trastuzumab: Herceptin
imatinib: Gleevec
fluorouracil: Adrucil

# glaucoma-agents
acetazolamide: Diamox
latanoprost: Xalatan
timolol: Timoptic
brimonidine: Alphagan
dorzolamide: Trusopt
pilocarpine: Isopto Carpine
travoprost: Travatan
bimatoprost: Lumigan

# topical-dermatologic-agents
tretinoin: Retin-A
mupirocin: Bactroban
silver sulfadiazine: Silvadene
triamcinolone: Kenalog

# electrolyte-replacements
potassium chloride: K-Dur, Klor-Con

# vitamins-and-minerals
phytonadione: Mephyton
vitamin k: Mephyton
calcitriol: Rocaltrol

# herbal-supplements
ginkgo biloba:
ginkgo:
ginseng:
saw palmetto:
black cohosh:
st. john wort:
st. john's wort:
st john's wort:
st john wort:
kava:
licorice:
echinacea:
ephedra:
garlic:
ginger:
valerian:
feverfew:
turmeric:
milk thistle:
evening primrose:
chamomile:
hawthorn:
goldenseal:

# antidotes-and-reversal-agents
naloxone: Narcan
flumazenil: Romazicon
deferoxamine: Desferal
fomepizole: Antizol
idarucizumab: Praxbind

# none
ranolazine: Ranexa
ivabradine: Corlanor
aspirin: Bayer, Ecotrin
filgrastim: Neupogen
pegfilgrastim: Neulasta
omalizumab: Xolair
atomoxetine: Strattera
glucagon: GlucaGen
octreotide: Sandostatin
mesalamine: Asacol
simethicone: Gas-X, Mylicon
pancrelipase: Creon
bethanechol: Urecholine
phenazopyridine: Pyridium
clomiphene: Clomid
rho(d) immune globulin: RhoGAM
isotretinoin: Accutane
sevelamer: Renvela
sodium polystyrene sulfonate: Kayexalate
calcium acetate: PhosLo
atropine: AtroPen`;

  // "Sulfamethoxazole - Trimethoprim" and "a and b" both become "a/b".
  function tidy(name) {
    return name.toLowerCase().trim()
      .replace(/\s+/g, ' ')
      .replace(/\s*(?:\/|\+| - | and | with )\s*/g, '/');
  }

  const SALTS = /\s+(hydrochloride|hcl|sodium|potassium|sulfate|succinate|tartrate|maleate|mesylate|besylate|citrate|acetate|phosphate|bromide|hydrobromide|fumarate|calcium|magnesium|bitartrate)$/;
  const common = new Map();
  let group = null;
  COMMON.trim().split('\n').forEach((line) => {
    if (!line) return;
    if (line.startsWith('# ')) {
      group = line === '# none' ? null : line.slice(2);
      return;
    }
    const at = line.indexOf(':');
    common.set(line.slice(0, at), { brands: line.slice(at + 1).trim(), classification: group });
  });

  function lookUp(name) {
    const generic = tidy(name);
    return common.get(generic) || common.get(generic.replace(SALTS, ''));
  }

  // World Health Organization (ATC) drug class codes and the box each belongs
  // in. The longest matching code wins. Skin and eye versions are left out
  // because many medications have one besides their main use.
  const ATC = {
    C09A: 'ace-inhibitors', C09B: 'ace-inhibitors',
    C09C: 'angiotensin-ii-receptor-blockers-arbs', C09D: 'angiotensin-ii-receptor-blockers-arbs',
    C07: 'beta-blockers', C08: 'calcium-channel-blockers', C02CA: 'alpha-blockers',
    C02AB: 'centrally-acting-alpha-2-agonists', C02AC: 'centrally-acting-alpha-2-agonists',
    C02D: 'vasodilators', C01DA: 'nitrates', C01AA: 'cardiac-glycosides', C01B: 'antidysrhythmics',
    C10: 'lipid-lowering-agents', C01CA: 'vasopressors-and-inotropes', C01CE: 'vasopressors-and-inotropes',
    C03A: 'thiazide-diuretics', C03BA: 'thiazide-diuretics', C03C: 'loop-diuretics',
    C03D: 'potassium-sparing-diuretics', B05BC: 'osmotic-diuretics',
    B01A: 'anticoagulants', B01AC: 'antiplatelets', B01AD: 'thrombolytics', B03: 'antianemics',
    R03A: 'bronchodilators', R03BB: 'bronchodilators', R03C: 'bronchodilators', R03DA: 'bronchodilators',
    R03BA: 'inhaled-corticosteroids', R03DC: 'leukotriene-modifiers', R06: 'antihistamines',
    R01AA: 'decongestants', R01B: 'decongestants', R05D: 'antitussives', R05CA: 'expectorants', R05CB: 'mucolytics',
    N03: 'anticonvulsants', N04: 'antiparkinson-agents', N06D: 'alzheimers-disease-agents',
    N02C: 'antimigraine-agents', N07AA: 'myasthenia-gravis-agents',
    N06A: 'antidepressants', N05A: 'antipsychotics', N05AN: 'mood-stabilizers', N05B: 'antianxiety-agents',
    N05C: 'sedative-hypnotics', N06B: 'cns-stimulants', N07B: 'substance-use-disorder-agents',
    N02A: 'opioid-analgesics', N02B: 'nonopioid-analgesics', M01A: 'nsaids',
    N01A: 'general-anesthetics', N01B: 'local-anesthetics',
    M03: 'skeletal-muscle-relaxants', M04: 'antigout-agents', M01C: 'antirheumatics-dmards',
    L04AB: 'antirheumatics-dmards', M05: 'osteoporosis-agents',
    J01: 'antibiotics', J02: 'antifungals', J04: 'antituberculars', J05: 'antivirals',
    J05AE: 'antiretrovirals-hiv', J05AG: 'antiretrovirals-hiv', J05AJ: 'antiretrovirals-hiv', J05AR: 'antiretrovirals-hiv',
    P: 'antiparasitics',
    A10A: 'insulins', A10B: 'oral-antidiabetics', A10BJ: 'glp-1-receptor-agonists',
    H01: 'pituitary-hormones', H02: 'systemic-corticosteroids', H03A: 'thyroid-hormones', H03B: 'antithyroid-agents',
    A02A: 'antacids', A02BA: 'h2-receptor-blockers', A02BB: 'mucosal-protectants', A02BC: 'proton-pump-inhibitors',
    A02BX: 'mucosal-protectants', A04: 'antiemetics', A06: 'laxatives', A07D: 'antidiarrheals',
    G04BD: 'urinary-antispasmodics', G04C: 'bph-agents', G04BE: 'erectile-dysfunction-agents',
    G03A: 'contraceptives', G03B: 'androgens', G03C: 'estrogens-and-progestins', G03D: 'estrogens-and-progestins',
    G02A: 'uterotonics', G02CA: 'tocolytics',
    J07: 'vaccines', L04: 'immunosuppressants', L01: 'antineoplastics', L02: 'antineoplastics',
    V03AB: 'antidotes-and-reversal-agents',
    S01E: 'glaucoma-agents', A11: 'vitamins-and-minerals', A12: 'electrolyte-replacements',
  };

  function fromCode(code) {
    for (let length = code.length; length > 0; length -= 1) {
      const match = ATC[code.slice(0, length)];
      if (match) return match;
    }
    return null;
  }

  async function rxnorm(path) {
    const response = await fetch('https://rxnav.nlm.nih.gov/REST/' + path, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw new Error('RxNorm answered ' + response.status);
    return response.json();
  }

  async function related(id, type) {
    const data = await rxnorm(`rxcui/${id}/related.json?tty=${type}`);
    return (data.relatedGroup?.conceptGroup || []).flatMap((group) => group.conceptProperties || []);
  }

  // Returns brand names, '' when there are none, or null when the lookup failed.
  async function brands(name) {
    const known = lookUp(name);
    if (known) return known.brands;
    try {
      const found = await rxnorm('rxcui.json?search=2&name=' + encodeURIComponent(name.trim()));
      const id = found.idGroup?.rxnormId?.[0];
      if (!id) return '';
      const wanted = (await related(id, 'IN')).length || 1;
      const candidates = (await related(id, 'BN'))
        .filter((brand) => brand.name.toLowerCase() !== name.trim().toLowerCase())
        .slice(0, 6);
      // Skip brands that mix in other medications.
      const counts = await Promise.all(candidates.map((brand) => related(brand.rxcui, 'IN')));
      return candidates.filter((_, i) => counts[i].length === wanted).slice(0, 2).map((b) => b.name).join(', ');
    } catch (error) {
      return null;
    }
  }

  // Returns the classification, or null when it is unknown or could be several.
  async function classification(name) {
    const known = lookUp(name);
    if (known) return known.classification;
    try {
      const data = await rxnorm('rxclass/class/byDrugName.json?relaSource=ATC&drugName=' + encodeURIComponent(name.trim()));
      const codes = (data.rxclassDrugInfoList?.rxclassDrugInfo || [])
        .filter((info) => info.minConcept.tty !== 'MIN' || name.includes('/'))
        .map((info) => fromCode(info.rxclassMinConceptItem.classId))
        .filter(Boolean);
      const options = [...new Set(codes)];
      return options.length === 1 ? options[0] : null;
    } catch (error) {
      return null;
    }
  }

  return { brands, classification };
})();
