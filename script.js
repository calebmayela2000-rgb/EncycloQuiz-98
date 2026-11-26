let questions = [];
let indexActuel = 0;
let score = 0;
let sonActive = true;

// Éléments de l'interface
const elCategorie = document.getElementById("categorie");
const elQuestion = document.getElementById("question-texte");
const elReponses = document.getElementById("zone-reponses");
const elFiche = document.getElementById("fiche-encyclopedie");
const elCompteur = document.getElementById("compteur");
const elScore = document.getElementById("score-affichage");
const elStatutConnexion = document.getElementById("statut-connexion");
const btnSuivant = document.getElementById("btn-suivant");
const btnSon = document.getElementById("btn-son");

// --- SYSTÈME AUDIO RÉTRO INTÉGRÉ (Sans fichiers MP3 externes) ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function jouerSon(type) {
    if (!sonActive) return;
    if (audioCtx.state === "suspended") audioCtx.resume();

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    const maintenant = audioCtx.currentTime;

    if (type === "clic") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(600, maintenant);
        gain.gain.setValueAtTime(0.1, maintenant);
        osc.start(maintenant);
        osc.stop(maintenant + 0.05);
    } else if (type === "bravo") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(523.25, maintenant); // Do
        osc.frequency.setValueAtTime(659.25, maintenant + 0.1); // Mi
        osc.frequency.setValueAtTime(783.99, maintenant + 0.2); // Sol
        gain.gain.setValueAtTime(0.15, maintenant);
        osc.start(maintenant);
        osc.stop(maintenant + 0.35);
    } else if (type === "erreur") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(220, maintenant);
        osc.frequency.linearRampToValueAtTime(140, maintenant + 0.3);
        gain.gain.setValueAtTime(0.12, maintenant);
        osc.start(maintenant);
        osc.stop(maintenant + 0.3);
    }
}

btnSon.onclick = () => {
    sonActive = !sonActive;
    btnSon.textContent = sonActive ? "🔊 Son : Activé" : "🔇 Son : Coupé";
};

// --- CHARGEMENT DES QUESTIONS (EN LIGNE + SECOURS) ---
async function demarrerPartie() {
    elCategorie.textContent = "Chargement...";
    elQuestion.textContent = "Interrogation de la base encyclopédique...";
    elReponses.innerHTML = "";
    elFiche.style.display = "none";
    elStatutConnexion.textContent = "🟡 Connexion en cours...";

    try {
        const controleur = new AbortController();
        const delai = setTimeout(() => controleur.abort(), 3000);

        const reponse = await fetch("https://quizzapi.fr", {
            signal: controleur.signal
        });
        clearTimeout(delai);

        if (!reponse.ok) throw new Error("API indisponible");
        const donnees = await reponse.json();

        questions = donnees.quizzes.map(item => {
            const tousLesChoix = [...item.badAnswers, item.answer].sort(() => Math.random() - 0.5);
            return {
                categorie: item.category.replace("_", " "),
                question: item.question,
                choix: tousLesChoix,
                bonneReponseTexte: item.answer,
                explicationSecours: `La bonne réponse était : ${item.answer}.`
            };
        });

        elStatutConnexion.textContent = "🟢 Mode : Base En Ligne + Wikipédia";

    } catch (erreur) {
        // Bascule automatique sur le fichier questions.js
        questions = [...baseDeSecours].sort(() => Math.random() - 0.5).slice(0, 5);
        elStatutConnexion.textContent = "💿 Mode : CD-ROM Local (Secours) + Wikipédia";
    }

    indexActuel = 0;
    score = 0;
    elScore.textContent = "Score : 0";
    chargerQuestion();
}

// --- AFFICHAGE DE LA QUESTION ---
function chargerQuestion() {
    elFiche.style.display = "none";
    elReponses.innerHTML = "";

    const q = questions[indexActuel];
    elCategorie.textContent = q.categorie;
    elQuestion.textContent = q.question;
    elCompteur.textContent = `Question ${indexActuel + 1} / ${questions.length}`;

    q.choix.forEach(texteChoix => {
        const bouton = document.createElement("button");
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
    tousLesBoutons.forEach(btn => btn.disabled = true);

    const elStatut = document.getElementById("statut-reponse");

    if (choixUtilisateur === q.bonneReponseTexte) {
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
            if (btn.textContent === q.bonneReponseTexte) btn.classList.add("correct");
        });
        elStatut.textContent = `❌ Mauvaise réponse (C'était : ${q.bonneReponseTexte})`;
        elStatut.style.color = "#c62828";
    }

    // Affichage immédiat de la fiche avec le texte local
    document.getElementById("fiche-titre").textContent = q.bonneReponseTexte;
    document.getElementById("fiche-explication").textContent = q.explicationSecours;
    const img = document.getElementById("fiche-image");
    img.style.display = "none";
    elFiche.style.display = "block";

    // Enrichissement automatique via Wikipédia
    try {
        const termeRecherche = encodeURIComponent(q.bonneReponseTexte);
        const wikiRep = await fetch(`https://wikipedia.org{termeRecherche}`);
        
        if (wikiRep.ok) {
            const wikiData = await wikiRep.json();
            if (wikiData.extract) {
                document.getElementById("fiche-explication").textContent = wikiData.extract;
            }
            if (wikiData.thumbnail && wikiData.thumbnail.source) {
                img.src = wikiData.thumbnail.source;
                img.style.display = "block";
            }
        }
    } catch (e) {
        // Si Wikipédia est hors ligne, la fiche locale reste affichée sans erreur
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
        elQuestion.textContent = `Exploration terminée ! Votre score final est de ${score} sur ${questions.length}.`;
        elReponses.innerHTML = "";
        elFiche.style.display = "none";

        const btnRejouer = document.createElement("button");
        btnRejouer.className = "btn-action";
        btnRejouer.textContent = "Lancer une nouvelle série ↺";
        btnRejouer.onclick = () => {
            jouerSon("clic");
            demarrerPartie();
        };
        elReponses.appendChild(btnRejouer);
    }
};

// Démarrage initial
demarrerPartie();
