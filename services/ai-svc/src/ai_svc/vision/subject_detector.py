"""Subject classification from extracted homework content.

The detector names one of the sixteen canonical homework subjects that
tutor-svc routes on (``CANONICAL_UPLOAD_SUBJECTS`` in
``services/tutor-svc/src/routes/homework.ts``), or ``OTHER`` when the text
does not show which subject it is.

It scores weighted cue patterns. Each pattern counts once, however often it
matches, so one repeated word cannot outvote the rest of the question. A
subject is reported only when it has enough evidence AND a clear lead over
the runner-up (``RESOLVE_THRESHOLD``). Anything short of that is reported as
``OTHER`` with ``resolved: false`` and the leading candidate, so the caller can
ask the learner instead of guessing. The detector never falls back to math.

The cue lists were written against the development fixtures in
``tests/fixtures/subject_detection_dev.json``. The Homework Helper held-out
case set is used only to measure the detector, never to tune it.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from typing import Any

logger = logging.getLogger(__name__)

DETECTOR_VERSION = "homework-subject-detector/2"

# The sixteen canonical upload subjects, spelled as tutor-svc's
# CANONICAL_UPLOAD_SUBJECTS spells them. ELA is the reading domain.
CANONICAL_SUBJECTS: tuple[str, ...] = (
    "MATH",
    "ELA",
    "WRITING",
    "SCIENCE",
    "HISTORY",
    "GEOGRAPHY",
    "CODING",
    "ENGINEERING",
    "ART",
    "MUSIC",
    "SPEECH",
    "WORLD_LANGUAGES",
    "SEL",
    "PHYSICAL_EDUCATION",
    "LIFE_SKILLS",
    "EXECUTIVE_FUNCTION",
)
UNRESOLVED = "OTHER"
VALID_SUBJECTS = {*CANONICAL_SUBJECTS, UNRESOLVED}

# Kept for callers that read the SKU from the detector. tutor-svc resolves the
# SKU itself (SUBJECT_TO_SKU) and does not read this field.
SUBJECT_TO_SKU: dict[str, str | None] = {
    "MATH": "ADDON_TUTOR_MATH",
    "ELA": "ADDON_TUTOR_ELA",
    "WRITING": "ADDON_TUTOR_ELA",
    "SCIENCE": "ADDON_TUTOR_SCIENCE",
    "HISTORY": "ADDON_TUTOR_HISTORY",
    "GEOGRAPHY": "ADDON_TUTOR_SOCIAL_STUDIES",
    "CODING": "ADDON_TUTOR_CODING",
    "ENGINEERING": "ADDON_TUTOR_STEM_DESIGN",
    "ART": "ADDON_TUTOR_CREATIVE_WRITING",
    "MUSIC": "ADDON_TUTOR_ARTS",
    "SPEECH": "ADDON_TUTOR_SPEECH",
    "WORLD_LANGUAGES": "ADDON_TUTOR_LANGUAGES",
    "SEL": "ADDON_TUTOR_SEL",
    "PHYSICAL_EDUCATION": "ADDON_TUTOR_PE_HEALTH",
    "LIFE_SKILLS": "ADDON_TUTOR_LIFE_SKILLS",
    "EXECUTIVE_FUNCTION": "ADDON_TUTOR_LIFE_SKILLS",
    "OTHER": None,
}

# Weights: 3 = names the subject almost on its own; 2 = typical of it;
# 1 = shared with other subjects, only useful alongside other cues.
# fmt: off
_CUES: dict[str, list[tuple[str, float]]] = {
    "MATH": [
        (r"\bsolve for\b", 3), (r"\bpolynomials?\b", 3), (r"\bslope\b", 3),
        (r"\bquotient\b", 3), (r"\bnumerator\b|\bdenominator\b", 3),
        (r"\bperimeter\b", 3), (r"\bdecimals?\b", 3), (r"\bfractions?\b", 3),
        (r"\bpercent(age)?s?\b", 3), (r"\bsquare roots?\b|\bsqrt\b|\\frac\{", 3),
        (r"\bintegrals?\b|\bderivatives?\b", 3), (r"\bcoefficients?\b", 3),
        (r"\bhypotenuse\b|\bpythag", 3), (r"\bmultipl(y|ying|ied|ication)\b", 3),
        (r"\bdivi(de|ded|ding|sion)\b", 3), (r"\bsubtract(ion|ing)?\b", 3),
        (r"\bround(ed)? to the nearest\b", 3), (r"\bnumber line\b", 3),
        (r"\bplace value\b", 3), (r"\bmedian\b", 3), (r"\bratios?\b", 3),
        (r"\bfactor(s|ise|ize)?\b", 2), (r"\bproportion(al)?\b", 2),
        (r"\bsum\b", 2), (r"\bangles?\b", 2), (r"\bcoordinates?\b", 2),
        (r"\bplus\b|\bminus\b", 2), (r"\bgreater\b|\bgreatest\b|\bfewer\b|\bfewest\b", 2),
        (r"\b[a-z]\s*=\s*-?\d|\d\s*=\s*-?\d|\d\s*[a-z]\s*[+\-=]", 2),
        (r"\d\s*[+\-*/\u00d7\u00f7]\s*\d", 2), (r"\bsimplify\b|\bevaluate the expression\b", 2),
        (r"\bequations?\b", 1), (r"\bdifference\b", 1), (r"\bproduct\b", 1),
        (r"\bhow many\b", 1), (r"\bcount\b", 1), (r"\barea\b", 1),
        (r"\btriangles?\b|\brectangles?\b|\bsquares?\b|\bcircles?\b", 1),
        (r"\bnumbers?\b", 1), (r"\bequals?\b", 1), (r"\bgraph\b", 1),
        (r"\b\d+\s*(cm|mm|km|m|in|inches|ft|feet|yards?|meters?)\b", 1),
    ],
    "ELA": [
        (r"\bmain idea\b", 3), (r"\bmain characters?\b", 3), (r"\bnarrator\b", 3),
        (r"\binfer(ence|ences|red)?\b", 3), (r"\brhym(e|es|ing)\b", 3),
        (r"\bsyllables?\b", 3), (r"\bphonics\b|\bvowels?\b|\bconsonants?\b", 3),
        (r"\bbeginning sound\b|\bsight words?\b", 3), (r"\bnovel\b", 3),
        (r"\bfiction\b|\bnonfiction\b", 3), (r"\bplot\b", 3),
        (r"\bfigurative language\b|\bmetaphor\b|\bsimile\b|\bpersonification\b|\balliteration\b|\bforeshadow", 3),
        (r"\bsynonyms?\b|\bantonyms?\b", 3), (r"\btext(ual)? evidence\b", 3),
        (r"\bstanzas?\b", 3), (r"\bpoint of view\b", 3), (r"\bauthor'?s purpose\b", 3),
        (r"\bthe (passage|story|text|poem|article)\b", 3),
        (r"\bpassage\b|\bstory\b", 2), (r"\bcharacters?\b", 2), (r"\bauthor\b", 2),
        (r"\btheme\b", 2), (r"\bpoem\b|\bpoetry\b", 2), (r"\bchapter\b", 2),
        (r"\bsetting\b", 2), (r"\bsummar(y|ize|ise)\b", 2), (r"\bvocabulary\b", 2),
        (r"\bparagraph \d\b", 2), (r"\bread\b", 1), (r"\bletters?\b", 1),
        (r"\bwords?\b", 1),
    ],
    "WRITING": [
        (
            r"\bwrite (a|an|one|two|three|your|the|this|my)?\s*(complete |short |new |persuasive |opinion |thank-you |friendly )?"
            r"(sentences?|paragraphs?|essays?|story|stories|letters?|poems?|summary|response|narrative|journal entry)\b",
            3,
        ),
        (r"\bthesis\b", 3), (r"\btopic sentences?\b", 3), (r"\bpunctuat(e|ion)\b", 3),
        (r"\bcapital letters?\b|\bcapitaliz", 3), (r"\brun-on\b|\bsentence fragments?\b", 3),
        (r"\brevis(e|ing|ion)\b", 3), (r"\bdraft\b", 3), (r"\bgrammar\b", 3),
        (r"\bbody paragraphs?\b", 3), (r"\btransition words?\b", 3),
        (r"\bcomplete sentences?\b", 3), (r"\bessays?\b", 3),
        (r"\bcommas?\b|\bapostrophes?\b|\bquotation marks\b|\bquestion mark\b|\bexclamation point\b", 3),
        (r"\bnouns?\b|\bpronouns?\b|\bverbs?\b|\badjectives?\b|\badverbs?\b|\bconjunctions?\b|\bprepositions?\b", 2),
        (r"\bedit(ing)?\b", 2), (r"\bpersuasive\b|\bopinion\b|\binformative\b|\bargumentative\b", 2),
        (r"\bspell(ing|ed)?\b", 2), (r"\bcit(e|ation)\b", 2),
        (r"\bsentences?\b", 1), (r"\bconclusion\b|\bintroduction\b", 1),
    ],
    "SCIENCE": [
        (r"\bphotosynthesis\b", 3), (r"\bhypothes[ie]s\b", 3), (r"\bexperiments?\b", 3),
        (r"\bmolecules?\b|\batoms?\b|\belectrons?\b|\bprotons?\b|\bneutrons?\b", 3),
        (r"\bcells?\b", 2), (r"\bmitochondri|\bnucleus\b|\borganisms?\b|\borganelles?\b", 3),
        (r"\becosystems?\b|\bfood (chain|web)s?\b|\bpredators?\b|\bprey\b", 3),
        (r"\bstates? of matter\b|\bmatter\b", 3), (r"\bsolids?\b|\bliquids?\b|\bgas(es)?\b", 2),
        (r"\bevaporat|\bcondens|\bfreez(e|es|ing)\b|\bmelt(s|ing)?\b", 2),
        (r"\bmagnet(s|ic|ism)?\b", 3), (r"\bgravity\b|\bfriction\b", 3), (r"\bforces?\b", 2),
        (r"\benergy\b", 2), (r"\bchemical\b|\bperiodic table\b", 3), (r"\breactions?\b", 2),
        (r"\belements?\b", 1), (r"\blife cycle\b|\bwater cycle\b", 3),
        (r"\bplants?\b|\bseeds?\b", 2), (r"\banimals?\b|\broots?\b|\bsunlight\b", 1),
        (r"\bhabitats?\b|\badaptations?\b", 2), (r"\bweather\b", 2),
        (r"\bplanets?\b|\bsolar system\b|\borbits?\b", 3), (r"\bmoon\b|\bstars?\b|\bsun\b", 1),
        (r"\bfossils?\b|\berosion\b|\bminerals?\b|\bvolcano(es)?\b|\bearthquakes?\b", 2),
        (r"\bcircuits?\b|\belectricity\b", 3), (r"\bgenes?\b|\bdna\b|\bheredity\b|\binherited traits?\b", 3),
        (r"\bmass\b|\bdensity\b|\bvelocity\b|\bacceleration\b|\bwavelengths?\b", 3),
        (r"\b(independent|dependent|controlled) variables?\b|\bscientific method\b", 3),
        (r"\bobserv(e|ation|ations)\b", 2), (r"\blab\b", 2), (r"\bthermometer\b", 2),
        (r"\btemperature\b|\bpredict\b", 1), (r"\b(H2O|CO2|O2|H2|NaCl)\b", 3),
    ],
    "HISTORY": [
        (r"\bpresidents?\b", 3), (r"\bwars?\b", 3), (r"\brevolution(ary)?\b", 3),
        (r"\bcolonists?\b|\bcolonies\b|\bcolonial\b", 3), (r"\bconstitution(al)?\b", 3),
        (r"\bamendments?\b|\bbill of rights\b|\bdeclaration of independence\b", 3),
        (r"\bcivil rights\b", 3), (r"\bbranches of government\b|\bgovernment\b", 3),
        (r"\bdemocra(cy|tic)\b", 3), (r"\bcitizens?(hip)?\b", 3), (r"\bvot(e|es|ing)\b|\belections?\b", 3),
        (r"\bcommunity helpers?\b", 3), (r"\btimelines?\b", 3), (r"\bcentur(y|ies)\b", 3),
        (r"\bancient\b|\bmedieval\b|\brenaissance\b|\bempires?\b|\bcivilizations?\b|\bdynast(y|ies)\b|\bpharaohs?\b", 3),
        (r"\bpilgrims?\b|\bslavery\b|\bimmigra(nt|nts|tion)\b|\btreat(y|ies)\b", 3),
        (r"\bgoods and services\b|\becono(my|mic|mics)\b", 3), (r"\bhistor(y|ic|ical)\b|\bprimary sources?\b", 3),
        (r"\bcongress\b|\bsenate\b|\bsupreme court\b|\bmayor\b|\bgovernor\b", 3),
        (r"\blaws?\b", 2), (r"\bcommunity\b", 2), (r"\bexplorers?\b", 2), (r"\bindependence\b", 2),
        (r"\btrade\b|\btax(es)?\b", 2), (r"\bflag\b|\bpledge\b", 2), (r"\bneeds and wants\b", 2),
        (r"\bproducers?\b|\bconsumers?\b", 1), (r"\brules?\b", 1), (r"\bholidays?\b|\btraditions?\b|\bculture\b", 1),
    ],
    "GEOGRAPHY": [
        (r"\bcontinents?\b", 3), (r"\boceans?\b", 3), (r"\bmaps?\b", 3), (r"\bcompass rose\b", 3),
        (r"\bcardinal directions?\b", 3), (r"\blatitude\b|\blongitude\b|\bequator\b|\bhemispheres?\b", 3),
        (r"\bcapital (city|of)\b", 3), (r"\blandforms?\b|\bglobe\b|\batlas\b", 3),
        (r"\b(north|south|east|west)\b", 2), (r"\bcountr(y|ies)\b", 2), (r"\brivers?\b", 2),
        (r"\bmountains?\b|\bmountain range\b", 2), (r"\bdeserts?\b", 2), (r"\bclimate\b", 2),
        (r"\bregions?\b", 2), (r"\bislands?\b|\bpeninsula\b|\bplateau\b|\bvalley\b|\blakes?\b", 2),
        (r"\bpopulation\b", 2), (r"\bcoast(al|line)?\b|\brainforests?\b", 2), (r"\bmap key\b|\blegend\b", 2),
        (
            r"\b(africa|asia|europe|australia|antarctica|north america|south america|pacific|atlantic|"
            r"indian ocean|arctic|amazon|nile|sahara|himalaya|andes|mississippi|egypt|canada|mexico|"
            r"china|india|brazil|japan|kenya|peru|france|germany|italy|spain)\b",
            2,
        ),
        (r"\bborders?\b|\bcit(y|ies)\b|\btowns?\b|\bearth\b", 1),
    ],
    "CODING": [
        (r"\bcod(e|es|ing)\b", 3), (r"\bloops?\b", 3), (r"\balgorithms?\b", 3),
        (r"\bdebug\b|\bbugs?\b", 3), (r"\bprint\s*\(", 3), (r"\bpseudocode\b", 3),
        (r"\barrays?\b", 3), (r"\bboolean\b", 3), (r"\bpython\b|\bjavascript\b|\bscratch\b|\bjava\b", 3),
        (r"\brepeat \d+ times\b", 3), (r"\bfor \w+ in\b|\brange\s*\(", 3), (r"\bif\s*\(|\bif\b[^.?\n]*:|\belse\b", 3),
        (r"\bbinary\b|\bcompil(e|er)\b", 3), (r"\bprograms?\b|\bprogramming\b", 2), (r"\bvariables?\b", 2),
        (r"\bfunctions?\b", 2), (r"\bcommands?\b|\binstructions?\b", 2), (r"\binputs?\b|\boutputs?\b", 2),
        (r"\brobot\b", 2), (r"\bsyntax\b", 2), (r"\breturns?\b", 1), (r"\blists?\b|\bindex\b|\belements?\b", 1),
        (r"\bprint\b|\bsequence\b|\bblocks?\b|\bstrings?\b", 1),
    ],
    "ENGINEERING": [
        (r"\bengineer(s|ing)?\b", 3), (r"\bdesign process\b", 3), (r"\bprototypes?\b", 3),
        (r"\bconstraints?\b", 3), (r"\bcriteria\b", 3), (r"\bredesign\b", 3), (r"\bsturd(y|ier|iest)\b", 3),
        (r"\begg[- ]drop\b|\bblueprints?\b", 3), (r"\bdesigns?\b", 2), (r"\bbuild(s|ing)?\b|\bbuilt\b", 2),
        (r"\bstructures?\b", 2), (r"\bbridges?\b|\btowers?\b", 2), (r"\bmaterials?\b", 2), (r"\bloads?\b", 2),
        (r"\bsimple machines?\b|\blevers?\b|\bpulleys?\b|\bwheel and axle\b|\binclined plane\b|\bgears?\b", 2),
        (r"\bpaper airplanes?\b", 2), (r"\bmodel\b|\btest(s|ed|ing)?\b|\bimprove\b", 1),
        (r"\bcardboard\b|\bstraws\b|\btape\b|\bpopsicle sticks\b|\bstrength\b|\bstrongest\b", 1),
    ],
    "ART": [
        (r"\bpaint(s|ing|ings|ed|brush)?\b", 3), (r"\bprimary colou?rs\b|\bsecondary colou?rs\b", 3),
        (r"\b(warm|cool) colou?rs\b|\bcolou?r wheel\b", 3), (r"\btexture\b", 3), (r"\bsculptures?\b", 3),
        (r"\bportraits?\b|\bself-portrait\b|\blandscape painting\b", 3), (r"\bartists?\b|\bartwork\b|\bart\b", 3),
        (r"\bcollage\b|\bcanvas\b|\bsketch(es|ing)?\b|\bshading\b|\bpottery\b", 3),
        (r"\belements of art\b|\bprinciples of design\b", 3), (r"\bmix (red|blue|yellow|white|black)\b", 3),
        (r"\bdraw(ing|ings|n)?\b", 2), (r"\bcolou?rs?\b", 2), (r"\bbrush\b|\bclay\b|\bcrayons?\b|\bmosaic\b", 2),
        (r"\bperspective\b|\bcontrast\b|\bhue\b|\btint\b", 2), (r"\blines?\b|\bshapes?\b|\bpatterns?\b|\bmuseum\b", 1),
    ],
    "MUSIC": [
        (r"\brhythms?\b", 3), (r"\bbeats?\b", 3), (r"\btempo\b", 3), (r"\bmelod(y|ies)\b", 3),
        (r"\b(quarter|half|whole|eighth|sixteenth) notes?\b", 3), (r"\binstruments?\b", 3),
        (r"\bsing(s|ing)?\b|\bsongs?\b", 3), (r"\bpitch\b", 3), (r"\bdynamics\b", 3),
        (r"\bforte\b|\bpiano\b|\bcrescendo\b|\bstaccato\b|\bfortissimo\b|\bpianissimo\b", 3),
        (r"\bclef\b|\btime signature\b", 3), (r"\bmusic(al|ian|ians)?\b", 3), (r"\bharmony\b", 3),
        (r"\bchoir\b|\borchestra\b|\bband\b|\bcomposers?\b|\blyrics\b", 3),
        (r"\b(ta|ti-ti|tika-tika|ta-a)\b", 3), (r"\b(do re mi|sol-?fa|solf[eè]ge)\b", 3),
        (r"\bstaff\b", 2), (r"\bpercussion\b|\bwoodwinds?\b|\bbrass\b|\bstring instruments?\b", 2),
        (r"\bdrums?\b|\bclap\b|\bchorus\b", 2), (r"\bnotes?\b|\bmeasures?\b|\bloud(ly)?\b|\bsoft(ly)?\b", 1),
    ],
    "SPEECH": [
        (r"/[a-z]{1,3}/", 3), (r"\btongue\b|\blips\b", 3), (r"\bpronounc(e|ing|iation)\b", 3),
        (r"\barticulat", 3), (r"\bspeech\b", 3), (r"\beye contact\b", 3), (r"\bconversations?\b", 3),
        (r"\bstutter|\bfluency\b|\bsmooth speech\b|\btone of voice\b", 3),
        (r"\bsay (the|these|this|each)( \w+)? (words?|sounds?|sentences?)\b", 2), (r"\bsay\b", 1),
        (r"\bspeak(s|ing|er|ers)?\b", 2), (r"\bpresentations?\b|\baudience\b", 2), (r"\bvoice\b", 2),
        (r"\btake turns\b|\bturn-taking\b", 2), (r"\bclearly\b|\bpaus(e|ing)\b|\bgestures?\b", 2),
        (r"\bintroduce yourself\b|\bbody language\b", 2),
        (r"\blisten(ing|er)?\b|\bvolume\b|\bpartner\b|\bsounds?\b|\bteeth\b", 1),
    ],
    "WORLD_LANGUAGES": [
        (
            r"\b(spanish|french|german|mandarin|chinese|japanese|italian|portuguese|arabic|latin|korean|"
            r"american sign language|sign language)\b",
            3,
        ),
        (r"\btranslat(e|ion|ing)\b", 3), (r"\bconjugat", 3), (r"[áéíóúñ¿¡çèàêôüßœ]", 3),
        (r"\bmasculine\b|\bfeminine\b", 3), (r"\bhow do you say\b", 3), (r"\b(el|la) or (el|la)\b", 3),
        (
            r"\b(hola|adi[oó]s|gracias|buenos|buenas|se[nñ]or|se[nñ]ora|amigo|amiga|escuela|libro|casa|perro|"
            r"gato|hablar|comer|vivir|estoy|tengo|soy|eres|somos|nosotros|ellos|usted)\b",
            3,
        ),
        (
            r"\b(bonjour|merci|oui|je|m'appelle|maison|chien|chat|nous|vous|avoir|[eê]tre|aujourd'hui|"
            r"bonsoir|salut)\b",
            3,
        ),
        (r"\b(hallo|danke|bitte|hund|katze|ich|guten|tag|nein)\b", 3),
        (r"\bin english\b", 2), (r"\bcognates?\b|\bvocabulary words?\b", 2),
    ],
    "SEL": [
        (r"\bfeel(s|ing|ings)?\b|\bfelt\b", 3), (r"\bemotions?\b|\bemotional\b", 3),
        (r"\bcalm( down)?\b", 3), (r"\bempath(y|ize|ise)\b", 3), (r"\bapologi[sz]e\b|\bsay sorry\b|\bsorry\b", 3),
        (r"\bcop(e|ing)\b|\bself-control\b|\bmindful(ness)?\b|\bgrowth mindset\b", 3),
        (r"\bbully(ing)?\b|\bpeer pressure\b|\bgrateful\b|\bgratitude\b", 3),
        (r"\b(angry|sad|happy|mad|upset|nervous|worried|frustrated|scared|afraid|excited|lonely|jealous|proud|embarrassed)\b", 2),
        (r"\bfriends?(hip)?\b", 2), (r"\bkind(ness)?\b|\brespect(ful)?\b|\bcompliments?\b", 2),
        (r"\bconflicts?\b", 2), (r"\bbreath(e|ing)?\b|\bdeep breath\b", 2), (r"\bleft out\b|\binclude\b", 2),
        (r"\bshar(e|ing)\b|\bhurt\b|\bmistakes?\b|\bcooperat", 1),
    ],
    "PHYSICAL_EDUCATION": [
        (r"\bexercis(e|es|ing)\b", 3), (r"\bwarm[- ]?up\b|\bcool[- ]?down\b", 3), (r"\bstretch(es|ing)?\b", 3),
        (r"\bheart rate\b|\bheartbeat\b|\bpulse\b", 3), (r"\bmuscles?\b", 3),
        (r"\bsports?\b|\bsoccer\b|\bbasketball\b|\bbaseball\b|\bfootball\b|\bvolleyball\b|\btennis\b|\bswim(ming)?\b", 3),
        (r"\bhealth(y|ier|iest)?\b", 3), (r"\bnutrition\b|\bnutrients?\b|\bfood groups?\b", 3),
        (r"\bhydrat(e|ed|ion)\b|\bdrink water\b", 3), (r"\bfitness\b|\bsportsmanship\b|\bphysical activity\b|\bgym\b", 3),
        (r"\bteam(s|mates?)?\b", 2), (r"\bball\b", 2), (r"\bfruits?\b|\bvegetables?\b|\bsnacks?\b", 2),
        (r"\bsleep\b", 2), (r"\bgerms?\b|\binjur(y|ies|ed)\b|\bhelmet\b", 2),
        (r"\b(run|running|jump|jumping|skip|hop|throw|catch|kick|dribble)\b", 1), (r"\bgame\b|\bcoach\b", 1),
    ],
    "LIFE_SKILLS": [
        (r"\bgrocer(y|ies)\b", 3), (r"\bbudget\b", 3), (r"\bbank\b|\bsavings? account\b|\bchecking account\b", 3),
        (r"\brecipes?\b|\bingredients?\b", 3), (r"\bcook(s|ing)?\b|\bkitchen\b|\bstove\b|\boven\b|\bmicrowave\b", 3),
        (r"\blaundry\b|\bwash (your |the )?clothes\b", 3), (r"\bchores?\b", 3),
        (r"\bwash(ing)? (your )?hands\b|\bhandwashing\b|\bbrush(ing)? (your )?teeth\b|\bhygiene\b|\bshower\b", 3),
        (r"\bjob (application|interview)s?\b|\brésumé\b|\bresume\b|\bemployer\b|\bpaycheck\b|\brent\b|\bbills?\b", 3),
        (r"\bcross the street\b|\btraffic lights?\b|\bcrosswalk\b|\bmake your bed\b|\bclean your room\b", 3),
        (r"\bstores?\b|\bshop(s|ping)?\b", 2), (r"\bbuy(s|ing)?\b|\bbought\b|\bcosts?\b|\bprices?\b|\bpay\b", 2),
        (r"\bmoney\b|\bdollars?\b|\$\s?\d", 2), (r"\bsafety\b|\bemergency\b|\b911\b|\bsmoke\b|\bfire alarm\b", 2),
        (r"\bbus\b|\baddress\b|\bphone number\b|\bmenu\b", 2), (r"\bfood\b|\bmeals?\b|\bclean\b", 1),
    ],
    "EXECUTIVE_FUNCTION": [
        (r"\bchecklists?\b", 3), (r"\bplanners?\b|\bagenda\b", 3),
        (r"\bdue (date|today|tomorrow|monday|tuesday|wednesday|thursday|friday|next week)\b|\bis due\b", 3),
        (r"\bprioriti[sz]e\b|\bpriorit(y|ies)\b", 3), (r"\btime management\b|\bmanage (your )?time\b", 3),
        (r"\b(break|split) (it|this|the task|the project|your \w+) into\b|\bsmaller steps\b|\bchunk", 3),
        (r"\bdistractions?\b", 3), (r"\bto-do list\b|\bdeadlines?\b|\bprocrastinat", 3),
        (r"\bestimate how long\b|\bhow long (will|does|did) (it|each|the)\b", 3),
        (r"\borgani[sz](e|ed|ing|ation)\b", 2), (r"\bschedule\b", 2), (r"\bplan\b", 2),
        (r"\bgoals?\b", 2), (r"\bfocus\b", 2), (r"\bremember\b|\bremind(er|ers)?\b", 2), (r"\broutine\b", 2),
        (r"\bbackpack\b|\bbinder\b|\bfolders?\b|\blocker\b", 2), (r"\bassignments?\b|\bstudy\b|\btimer\b", 2),
        (r"\bsteps\b|\btasks?\b|\bnotes\b|\bfirst\b", 1),
    ],
}
# fmt: on

_COMPILED: dict[str, list[tuple[re.Pattern[str], float]]] = {
    subject: [(re.compile(pattern, re.IGNORECASE), weight) for pattern, weight in cues]
    for subject, cues in _CUES.items()
}

# A subject is reported when confidence reaches this. Confidence is the lead
# over the runner-up as a share of the top score, scaled down while the top
# score is below FULL_EVIDENCE. Examples: one strong cue and nothing else → 0.75;
# a lone typical cue (2) → 0.5; scores 4 vs 3 → 0.25 (unresolved).
RESOLVE_THRESHOLD = 0.5
FULL_EVIDENCE = 4.0


@dataclass
class DetectedSubject:
    subject: str
    confidence: float
    method: str
    required_sku: str | None = None
    # False when the text did not show a subject clearly enough; `subject` is
    # then OTHER and `candidate` names the leading subject, if any scored.
    resolved: bool = False
    candidate: str | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "subject": self.subject,
            "confidence": self.confidence,
            "method": self.method,
            "required_sku": self.required_sku or SUBJECT_TO_SKU.get(self.subject),
            "resolved": self.resolved,
            "candidate": self.candidate,
            "detector_version": DETECTOR_VERSION,
        }


def _unresolved(confidence: float = 0.0, candidate: str | None = None) -> DetectedSubject:
    return DetectedSubject(
        subject=UNRESOLVED,
        confidence=confidence,
        method="pattern",
        resolved=False,
        candidate=candidate,
    )


async def detect_subject(text: str) -> DetectedSubject:
    return classify_subject(text)


def classify_subject(text: str) -> DetectedSubject:
    """Synchronous classification; `detect_subject` is the async entry point."""
    if not text or not text.strip():
        return _unresolved()

    scores = score_subjects(text)
    ranked = sorted(scores.items(), key=lambda item: item[1], reverse=True)
    if not ranked or ranked[0][1] <= 0:
        return _unresolved()

    top_subject, top = ranked[0]
    second = ranked[1][1] if len(ranked) > 1 else 0.0
    confidence = round(((top - second) / top) * min(1.0, top / FULL_EVIDENCE), 3)
    if confidence < RESOLVE_THRESHOLD:
        return _unresolved(confidence=confidence, candidate=top_subject if top > second else None)
    return DetectedSubject(
        subject=top_subject,
        confidence=confidence,
        method="pattern",
        required_sku=SUBJECT_TO_SKU.get(top_subject),
        resolved=True,
    )


def score_subjects(text: str) -> dict[str, float]:
    """Each subject's summed cue weight; every cue counts at most once."""
    scores: dict[str, float] = {}
    for subject, cues in _COMPILED.items():
        total = sum(weight for pattern, weight in cues if pattern.search(text))
        if total > 0:
            scores[subject] = total
    return scores
