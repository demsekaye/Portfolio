// Finds brand names for a generic medication name.
// Common medications come from the list below. Anything else is looked up in
// RxNorm, the National Library of Medicine's free drug name service.
window.findBrandNames = (function () {
  const COMMON = `
lisinopril: Prinivil, Zestril
enalapril: Vasotec
captopril: Capoten
ramipril: Altace
benazepril: Lotensin
quinapril: Accupril
fosinopril: Monopril
losartan: Cozaar
valsartan: Diovan
irbesartan: Avapro
candesartan: Atacand
olmesartan: Benicar
telmisartan: Micardis
sacubitril/valsartan: Entresto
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
sotalol: Betapace
amlodipine: Norvasc
nifedipine: Procardia, Adalat
diltiazem: Cardizem
verapamil: Calan
nicardipine: Cardene
felodipine: Plendil
prazosin: Minipress
doxazosin: Cardura
terazosin: Hytrin
clonidine: Catapres
guanfacine: Tenex, Intuniv
methyldopa: Aldomet
hydralazine: Apresoline
minoxidil: Loniten
nitroprusside: Nitropress
nitroglycerin: Nitrostat
isosorbide mononitrate: Imdur
isosorbide dinitrate: Isordil
ranolazine: Ranexa
digoxin: Lanoxin
amiodarone: Pacerone
adenosine: Adenocard
flecainide: Tambocor
propafenone: Rythmol
dofetilide: Tikosyn
ivabradine: Corlanor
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
norepinephrine: Levophed
epinephrine: Adrenalin, EpiPen
vasopressin: Vasostrict
furosemide: Lasix
bumetanide: Bumex
torsemide: Demadex
hydrochlorothiazide: Microzide
chlorthalidone: Thalitone
metolazone: Zaroxolyn
spironolactone: Aldactone
eplerenone: Inspra
triamterene: Dyrenium
amiloride: Midamor
mannitol: Osmitrol
acetazolamide: Diamox
warfarin: Coumadin, Jantoven
enoxaparin: Lovenox
dalteparin: Fragmin
fondaparinux: Arixtra
apixaban: Eliquis
rivaroxaban: Xarelto
dabigatran: Pradaxa
argatroban: Acova
bivalirudin: Angiomax
clopidogrel: Plavix
prasugrel: Effient
ticagrelor: Brilinta
cilostazol: Pletal
aspirin: Bayer, Ecotrin
alteplase: Activase
tenecteplase: TNKase
epoetin alfa: Epogen, Procrit
darbepoetin alfa: Aranesp
filgrastim: Neupogen
pegfilgrastim: Neulasta
iron dextran: INFeD
iron sucrose: Venofer
ferrous sulfate: Feosol
albuterol: Ventolin, ProAir, Proventil
levalbuterol: Xopenex
salmeterol: Serevent
ipratropium: Atrovent
tiotropium: Spiriva
ipratropium/albuterol: Combivent, DuoNeb
theophylline: Theo-24
fluticasone: Flovent, Flonase
budesonide: Pulmicort
beclomethasone: Qvar
mometasone: Nasonex, Asmanex
fluticasone/salmeterol: Advair
budesonide/formoterol: Symbicort
montelukast: Singulair
zafirlukast: Accolate
omalizumab: Xolair
diphenhydramine: Benadryl
loratadine: Claritin
cetirizine: Zyrtec
fexofenadine: Allegra
desloratadine: Clarinex
hydroxyzine: Vistaril, Atarax
pseudoephedrine: Sudafed
oxymetazoline: Afrin
phenylephrine: Neo-Synephrine
benzonatate: Tessalon
dextromethorphan: Delsym
guaifenesin: Mucinex
acetylcysteine: Mucomyst, Acetadote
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
carbidopa/levodopa: Sinemet
levodopa/carbidopa: Sinemet
pramipexole: Mirapex
ropinirole: Requip
selegiline: Eldepryl
rasagiline: Azilect
entacapone: Comtan
benztropine: Cogentin
amantadine: Symmetrel
donepezil: Aricept
rivastigmine: Exelon
galantamine: Razadyne
memantine: Namenda
sumatriptan: Imitrex
rizatriptan: Maxalt
zolmitriptan: Zomig
erenumab: Aimovig
pyridostigmine: Mestinon
neostigmine: Bloxiverz
edrophonium: Enlon
interferon beta-1a: Avonex, Rebif
glatiramer: Copaxone
fingolimod: Gilenya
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
lithium: Lithobid, Eskalith
lithium carbonate: Lithobid, Eskalith
lorazepam: Ativan
diazepam: Valium
alprazolam: Xanax
clonazepam: Klonopin
chlordiazepoxide: Librium
midazolam: Versed
flumazenil: Romazicon
buspirone: BuSpar
zolpidem: Ambien
eszopiclone: Lunesta
zaleplon: Sonata
temazepam: Restoril
ramelteon: Rozerem
suvorexant: Belsomra
methylphenidate: Ritalin, Concerta
dextroamphetamine: Dexedrine
amphetamine/dextroamphetamine: Adderall
lisdexamfetamine: Vyvanse
atomoxetine: Strattera
modafinil: Provigil
disulfiram: Antabuse
acamprosate: Campral
naltrexone: Vivitrol, ReVia
buprenorphine: Subutex, Sublocade
buprenorphine/naloxone: Suboxone
methadone: Dolophine
varenicline: Chantix
naloxone: Narcan
morphine: MS Contin
hydromorphone: Dilaudid
fentanyl: Sublimaze, Duragesic
oxycodone: OxyContin, Roxicodone
oxycodone/acetaminophen: Percocet
hydrocodone/acetaminophen: Norco, Vicodin
meperidine: Demerol
tramadol: Ultram
acetaminophen: Tylenol
ibuprofen: Advil, Motrin
naproxen: Aleve, Naprosyn
ketorolac: Toradol
celecoxib: Celebrex
meloxicam: Mobic
diclofenac: Voltaren
indomethacin: Indocin
lidocaine: Xylocaine
bupivacaine: Marcaine
propofol: Diprivan
ketamine: Ketalar
etomidate: Amidate
dexmedetomidine: Precedex
succinylcholine: Anectine, Quelicin
rocuronium: Zemuron
dantrolene: Dantrium
cyclobenzaprine: Flexeril
baclofen: Lioresal
methocarbamol: Robaxin
tizanidine: Zanaflex
carisoprodol: Soma
metaxalone: Skelaxin
allopurinol: Zyloprim
febuxostat: Uloric
colchicine: Colcrys
methotrexate: Trexall
hydroxychloroquine: Plaquenil
leflunomide: Arava
sulfasalazine: Azulfidine
adalimumab: Humira
etanercept: Enbrel
infliximab: Remicade
rituximab: Rituxan
alendronate: Fosamax
risedronate: Actonel
ibandronate: Boniva
zoledronic acid: Reclast, Zometa
raloxifene: Evista
denosumab: Prolia
teriparatide: Forteo
calcitonin: Miacalcin
calcitonin salmon: Miacalcin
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
isoniazid: Nydrazid
rifampin: Rifadin
ethambutol: Myambutol
fluconazole: Diflucan
ketoconazole: Nizoral
amphotericin b: Fungizone
nystatin: Mycostatin
terbinafine: Lamisil
voriconazole: Vfend
acyclovir: Zovirax
valacyclovir: Valtrex
famciclovir: Famvir
ganciclovir: Cytovene
oseltamivir: Tamiflu
remdesivir: Veklury
zidovudine: Retrovir
lamivudine: Epivir
tenofovir: Viread
efavirenz: Sustiva
raltegravir: Isentress
dolutegravir: Tivicay
emtricitabine/tenofovir: Truvada
ivermectin: Stromectol
albendazole: Albenza
permethrin: Nix, Elimite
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
liraglutide: Victoza, Saxenda
semaglutide: Ozempic, Wegovy, Rybelsus
dulaglutide: Trulicity
exenatide: Byetta
tirzepatide: Mounjaro, Zepbound
glucagon: GlucaGen
levothyroxine: Synthroid, Levoxyl
liothyronine: Cytomel
methimazole: Tapazole
prednisone: Deltasone
prednisolone: Orapred
methylprednisolone: Medrol, Solu-Medrol
hydrocortisone: Cortef, Solu-Cortef
dexamethasone: Decadron
fludrocortisone: Florinef
desmopressin: DDAVP
octreotide: Sandostatin
somatropin: Genotropin, Humatrope
calcium carbonate: Tums
aluminum hydroxide: Amphojel
magnesium hydroxide: Milk of Magnesia
famotidine: Pepcid
cimetidine: Tagamet
ranitidine: Zantac
nizatidine: Axid
omeprazole: Prilosec
esomeprazole: Nexium
pantoprazole: Protonix
lansoprazole: Prevacid
rabeprazole: Aciphex
dexlansoprazole: Dexilant
sucralfate: Carafate
misoprostol: Cytotec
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
loperamide: Imodium
diphenoxylate/atropine: Lomotil
bismuth subsalicylate: Pepto-Bismol
mesalamine: Asacol
simethicone: Gas-X, Mylicon
pancrelipase: Creon
oxybutynin: Ditropan
tolterodine: Detrol
solifenacin: Vesicare
mirabegron: Myrbetriq
bethanechol: Urecholine
phenazopyridine: Pyridium
tamsulosin: Flomax
finasteride: Proscar, Propecia
dutasteride: Avodart
alfuzosin: Uroxatral
sildenafil: Viagra, Revatio
tadalafil: Cialis
vardenafil: Levitra
medroxyprogesterone: Depo-Provera, Provera
conjugated estrogens: Premarin
estradiol: Estrace
levonorgestrel: Plan B, Mirena
etonogestrel: Nexplanon
clomiphene: Clomid
testosterone: AndroGel
oxytocin: Pitocin
methylergonovine: Methergine
carboprost: Hemabate
dinoprostone: Cervidil
terbutaline: Brethine
rho(d) immune globulin: RhoGAM
betamethasone: Celestone
cyclosporine: Sandimmune, Neoral
tacrolimus: Prograf
mycophenolate: CellCept
azathioprine: Imuran
sirolimus: Rapamune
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
latanoprost: Xalatan
timolol: Timoptic
brimonidine: Alphagan
dorzolamide: Trusopt
pilocarpine: Isopto Carpine
travoprost: Travatan
bimatoprost: Lumigan
isotretinoin: Accutane
tretinoin: Retin-A
mupirocin: Bactroban
silver sulfadiazine: Silvadene
triamcinolone: Kenalog
clotrimazole: Lotrimin
potassium chloride: K-Dur, Klor-Con
sevelamer: Renvela
sodium polystyrene sulfonate: Kayexalate
calcium acetate: PhosLo
cyanocobalamin: Nascobal
phytonadione: Mephyton
vitamin k: Mephyton
calcitriol: Rocaltrol
deferoxamine: Desferal
atropine: AtroPen
fomepizole: Antizol
idarucizumab: Praxbind`;

  // "Sulfamethoxazole - Trimethoprim" and "a and b" both become "a/b".
  function tidy(name) {
    return name.toLowerCase().trim()
      .replace(/\s+/g, ' ')
      .replace(/\s*(?:\/|\+| - | and | with )\s*/g, '/');
  }

  const SALTS = /\s+(hydrochloride|hcl|sodium|potassium|sulfate|succinate|tartrate|maleate|mesylate|besylate|citrate|acetate|phosphate|bromide|hydrobromide|fumarate|calcium|magnesium|bitartrate)$/;
  const common = new Map(COMMON.trim().split('\n').map((line) => {
    const at = line.indexOf(': ');
    return [line.slice(0, at), line.slice(at + 2)];
  }));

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
  return async function findBrandNames(name) {
    const generic = tidy(name);
    const known = common.get(generic) || common.get(generic.replace(SALTS, ''));
    if (known) return known;
    try {
      const found = await rxnorm('rxcui.json?search=2&name=' + encodeURIComponent(name.trim()));
      const id = found.idGroup?.rxnormId?.[0];
      if (!id) return '';
      const wanted = (await related(id, 'IN')).length || 1;
      const brands = (await related(id, 'BN'))
        .filter((brand) => brand.name.toLowerCase() !== generic)
        .slice(0, 6);
      // Skip brands that mix in other medications.
      const counts = await Promise.all(brands.map((brand) => related(brand.rxcui, 'IN')));
      return brands.filter((_, i) => counts[i].length === wanted).slice(0, 2).map((b) => b.name).join(', ');
    } catch (error) {
      return null;
    }
  };
})();
