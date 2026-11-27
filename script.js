let questions = [];
let indexActuel = 0;
let score = 0;
let sonActive = true;

// Éléments de l'interface
const elCategorie = document.getElementById("categorie");
const elNiveau = document.getElementById("niveau");
const elQuestion = document.getElementById("question-texte");
const elReponses = document.getElementById("zone-reponses");
const elFiche = document.getElementById("fiche-encyclopedie");
const elCompteur = document.getElementById("compteur");
const elScore = document.getElementById("score-affichage");
const elStatutConnexion = document.getElementById("statut-connexion");
const btnSuivant = document.getElementById("btn-suivant");
const btnSon = document.getElementById("btn-son");
const btnTheme = document.getElementById("btn-theme");
const btnLancer = document.getElementById("btn-lancer");
const selectCategorie = document.getElementById("select-categorie");
const selectDifficulte = document.getElementById("select-difficulte");

// --- NORMALISATION FIABLE DES RÉPONSES ---
function normaliserTexte(texte) {
    return String(texte || "")
        .replace(/&quot;/g, '"')
        .replace(/&#039;|&apos;/g, "'")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function melangerTableau(tableau) {
    const copie = [...tableau];
    for (let i = copie.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copie[i], copie[j]] = [copie[j], copie[i]];
    }
    return copie;
}

// --- SYSTÈME AUDIO RÉTRO INTÉGRÉ ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function jouerSon(type) {
    if (!sonActive) return;
    if (audioCtx.state === "suspended") {
        audioCtx.resume();
    }

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    const maintenant = audioCtx.currentTime;

    if (type === "clic") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(600, maintenant);
        gain.gain.setValueAtTime(0.08, maintenant);
        osc.start(maintenant);
        osc.stop(maintenant + 0.05);
    } else if (type === "bravo") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(523.25, maintenant);
        osc.frequency.setValueAtTime(659.25, maintenant + 0.1);
        osc.frequency.setValueAtTime(783.99, maintenant + 0.2);
        gain.gain.setValueAtTime(0.12, maintenant);
        osc.start(maintenant);
        osc.stop(maintenant + 0.35);
    } else if (type === "erreur") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(220, maintenant);
        osc.frequency.linearRampToValueAtTime(140, maintenant + 0.3);
        gain.gain.setValueAtTime(0.1, maintenant);
        osc.start(maintenant);
        osc.stop(maintenant + 0.3);
    }
}

btnSon.onclick = () => {
    sonActive = !sonActive;
    btnSon.textContent = sonActive ? "🔊 Son : Activé" : "🔇 Son : Coupé";
};

// --- BASCULE THÈME ANNÉES 90 / MODERNE ---
function appliquerTheme(theme) {
    const estModerne = theme === "moderne";
    document.body.classList.toggle("theme-moderne", estModerne);
    document.body.classList.toggle("theme-90s", !estModerne);
    btnTheme.textContent = estModerne ? "🎨 Thème : Moderne" : "🎨 Thème : Années 90";
    try {
        localStorage.setItem("encycloquiz_theme", theme);
    } catch (e) {
        // Ignore si localStorage est bloqué
    }
}

btnTheme.onclick = () => {
    const estActuellementModerne = document.body.classList.contains("theme-moderne");
    appliquerTheme(estActuellementModerne ? "90s" : "moderne");
    jouerSon("clic");
};

// --- FILTRAGE LOCAL DE SECOURS ---
function filtrerSecours(categorie, difficulte) {
    return melangerTableau(baseDeSecours).filter(item => {
        const okCat = categorie === "all" || item.categorie === categorie;
        const okDif = difficulte === "all" || item.difficulte === difficulte;
        return okCat && okDif;
    });
}

// --- CHARGEMENT DES QUESTIONS (QUIZZAPI + SECOURS) ---
async function demarrerPartie() {
    const categorieChoisie = selectCategorie.value;
    const difficulteChoisie = selectDifficulte.value;
    const cibleQuestions = 10;

    elCategorie.textContent = "Chargement...";
    elNiveau.textContent = "";
    elQuestion.textContent = "Interrogation de la base encyclopédique...";
    elReponses.innerHTML = "";
    elFiche.className = "fiche-cachee";
    elStatutConnexion.textContent = "🟡 Connexion à QuizzAPI...";

    const params = new URLSearchParams({ limit: String(cibleQuestions) });
    if (categorieChoisie !== "all") params.set("category", categorieChoisie);
    if (difficulteChoisie !== "all") params.set("difficulty", difficulteChoisie);

    try {
        const controleur = new AbortController();
        const delai = setTimeout(() => controleur.abort(), 3500);

        const reponse = await fetch(`https://quizzapi.fr/api/v2/quiz?${params.toString()}`, {
            signal: controleur.signal
        });
        clearTimeout(delai);

        if (!reponse.ok) throw new Error("Réponse API invalide");
        const donnees = await reponse.json();
        const listeApi = Array.isArray(donnees.quizzes) ? donnees.quizzes : [];

        let questionsFormatees = listeApi.map(item => {
            const choixMelanges = melangerTableau([...(item.badAnswers || []), item.answer]);
            return {
                categorie: (item.category || "Général").replace(/_/g, " "),
                difficulte: item.difficulty || "moyen",
                question: item.question,
                choix: choixMelanges,
                bonneReponseTexte: item.answer,
                wikiTitre: item.answer,
                explicationSecours: `Réponse de référence : ${item.answer}.`
            };
        });

        // Compléter jusqu'à 10 questions si l'API renvoie moins d'éléments
        if (questionsFormatees.length < cibleQuestions) {
            const complement = filtrerSecours(categorieChoisie, difficulteChoisie);
            for (const qSecours of complement) {
                if (questionsFormatees.length >= cibleQuestions) break;
                const dejaPresente = questionsFormatees.some(
                    q => normaliserTexte(q.question) === normaliserTexte(qSecours.question)
                );
                if (!dejaPresente) {
                    questionsFormatees.push(qSecours);
                }
            }
        }

        if (questionsFormatees.length === 0) {
            questionsFormatees = melangerTableau(baseDeSecours).slice(0, cibleQuestions);
        }

        questions = questionsFormatees.slice(0, cibleQuestions);
        elStatutConnexion.textContent = `🟢 QuizzAPI + Wikipédia (${questions.length} questions)`;
    } catch (erreur) {
        let secours = filtrerSecours(categorieChoisie, difficulteChoisie);
        if (secours.length === 0) {
            secours = melangerTableau(baseDeSecours);
        }
        questions = secours.slice(0, cibleQuestions);
        elStatutConnexion.textContent = `💿 Mode Hors Ligne / Secours (${questions.length} questions)`;
    }

    indexActuel = 0;
    score = 0;
    elScore.textContent = "Score : 0";
    chargerQuestion();
}

// --- AFFICHAGE DE LA QUESTION ---
function chargerQuestion() {
    elFiche.className = "fiche-cachee";
    elReponses.innerHTML = "";

    const q = questions[indexActuel];
    elCategorie.textContent = q.categorieLabel || q.categorie;
    elNiveau.textContent = `Niveau : ${q.difficulte}`;
    elQuestion.textContent = q.question;
    elCompteur.textContent = `Question ${indexActuel + 1} / ${questions.length}`;

    q.choix.forEach(texteChoix => {
        const bouton = document.createElement("button");
        bouton.type = "button";
        bouton.className = "btn-reponse";
        bouton.textContent = texteChoix;
        bouton.onclick = () => verifierReponse(texteChoix, bouton);
        elReponses.appendChild(bouton);
    });
}

// --- VÉRIFICATION ET FICHE WIKIPÉDIA ---
async function verifierReponse(choixUtilisateur, boutonClique) {
    const q = questions[indexActuel];
    const tousLesBoutons = document.querySelectorAll(".btn-reponse");
    tousLesBoutons.forEach(btn => {
        btn.disabled = true;
    });

    const bonneNorm = normaliserTexte(q.bonneReponseTexte);
    const choixNorm = normaliserTexte(choixUtilisateur);
    const estCorrect = choixNorm === bonneNorm;

    const elStatut = document.getElementById("statut-reponse");

    if (estCorrect) {
        jouerSon("bravo");
        boutonClique.classList.add("correct");
        score++;
        elScore.textContent = `Score : ${score}`;
        elStatut.textContent = "✅ Exact !";
        elStatut.style.color = "#2e7d32";
    } else {
        jouerSon("erreur");
        boutonClique.classList.add("incorrect");
        tousLesBoutons.forEach(btn => {
            if (normaliserTexte(btn.textContent) === bonneNorm) {
                btn.classList.add("correct");
            }
        });
        elStatut.textContent = `❌ Mauvaise réponse — Réponse attendue : ${q.bonneReponseTexte}`;
        elStatut.style.color = "#c62828";
    }

    // Affichage immédiat de la fiche locale
    document.getElementById("fiche-titre").textContent = q.wikiTitre || q.bonneReponseTexte;
    document.getElementById("fiche-explication").textContent = q.explicationSecours;
    const img = document.getElementById("fiche-image");
    img.style.display = "none";
    img.removeAttribute("src");
    elFiche.className = "fiche-visible";

    // Enrichissement automatique via Wikipédia FR
    try {
        const termeRecherche = encodeURIComponent(q.wikiTitre || q.bonneReponseTexte);
        const wikiRep = await fetch(`https://fr.wikipedia.org/api/rest_v1/page/summary/${termeRecherche}`);

        if (wikiRep.ok) {
            const wikiData = await wikiRep.json();
            if (wikiData.title) {
                document.getElementById("fiche-titre").textContent = wikiData.title;
            }
            if (wikiData.extract) {
                document.getElementById("fiche-explication").textContent = wikiData.extract;
            }
            if (wikiData.thumbnail && wikiData.thumbnail.source) {
                img.src = wikiData.thumbnail.source;
                img.style.display = "block";
            }
        }
    } catch (e) {
        // Conservé en mode hors ligne : la fiche locale reste affichée
    }
}

// --- NAVIGATION ---
btnSuivant.onclick = () => {
    jouerSon("clic");
    indexActuel++;
    if (indexActuel < questions.length) {
        chargerQuestion();
    } else {
        elCategorie.textContent = "Bilan de la session";
        elNiveau.textContent = `Score : ${score}/${questions.length}`;
        elQuestion.textContent = `Exploration terminée ! Vous avez obtenu ${score} bonne(s) réponse(s) sur ${questions.length}.`;
        elReponses.innerHTML = "";
        elFiche.className = "fiche-cachee";

        const btnRejouer = document.createElement("button");
        btnRejouer.type = "button";
        btnRejouer.className = "btn-action";
        btnRejouer.textContent = "Lancer une nouvelle série ↺";
        btnRejouer.onclick = () => {
            jouerSon("clic");
            demarrerPartie();
        };
        elReponses.appendChild(btnRejouer);
    }
};

btnLancer.onclick = () => {
    jouerSon("clic");
    demarrerPartie();
};

// Initialisation du thème sauvegardé et lancement
try {
    const themeSauvegarde = localStorage.getItem("encycloquiz_theme");
    if (themeSauvegarde === "moderne" || themeSauvegarde === "90s") {
        appliquerTheme(themeSauvegarde);
    }
} catch (e) {
    appliquerTheme("90s");
}

demarrerPartie();
