import WaveSurfer from './node_modules/wavesurfer.js/dist/wavesurfer.esm.js';
import confetti from './node_modules/canvas-confetti/dist/confetti.module.mjs';

// Sélection des éléments HTML
const appContainer = document.querySelector(".app-container");
// Ecran
const ecranSetup = document.getElementById("setup-screen");
const ecranGame = document.getElementById("game-screen");
// Contrôle de départ
const themeInput = document.getElementById("theme-input");
const startBtn = document.getElementById("start-btn");
const homeBtn = document.getElementById("home-btn");
// Affichage du score 
const scoreBadge = document.getElementById("score-badge");
const score = document.getElementById("score");
const totalQuestion = document.getElementById("total-questions");
// Zone de jeu 
const barTimer = document.getElementById("timer-bar");
const coverAlbum = document.getElementById("album-cover");
const playBtn = document.getElementById("play-pause-btn");
const waveForm = document.getElementById("waveform");
// Formulaire & Feedback
const guessForm = document.getElementById("guess-form");
const guessInput = document.getElementById("guess-input");
const skipBtn = document.getElementById("skip-btn")
const feedbackMsg = document.getElementById("feedback-message");
const nextBtn = document.getElementById("next-btn");
const historySection = document.getElementById("history-section");
const historyList = document.getElementById("history-list");

// Déclaration des variables d'état de jeu
let tabMusic = []; // Tableau qui stocke les morceaux récupérer de l'API
let idMusic = 0 // Index du morceau sélectionner
let scorePlayer = 0 // Score du joueur
let waveInst = null // instance de wavesurfer
let timer = null // stocker l'identifiant du timer
let musiquesVues = JSON.parse(localStorage.getItem("musiquesVues")) || []; // Cache des morceaux déjà passés
let searchMode = "artist"; // Mode choisi sur l'accueil ("artist" ou "genre")

function normaliser(texte) {
    return texte.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function distanceLevenshtein(a, b) {
    const grille = [];
    for (let i = 0; i <= a.length; i++) {
        grille.push(new Array(b.length + 1).fill(0));
        grille[i][0] = i;
    }
    for (let j = 0; j <= b.length; j++) {
        grille[0][j] = j
    }
    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            grille[0][j] = j;
            if (a[i - 1] === b[j - 1]) {
                grille[i][j] = grille[i - 1][j - 1];
            } else {
                grille[i][j] = 1 + Math.min(grille[i - 1][j], grille[i][j - 1], grille[i - 1][j - 1])
            }
        }
    }
    return grille[a.length][b.length]
}
function monIncludes(reference, saisie) {
    if (reference.includes(saisie)) {
        return true;
    }
    const refSansEspaces = reference.replace(/\s+/g, "");
    const saisieSansEspaces = saisie.replace(/\s+/g, "");
    if (refSansEspaces.includes(saisieSansEspaces)) {
        return true;
    }
    const tolerance = saisie.length < 6 ? 1 : 2;
    const motsRef = reference.split(" ");
    const motsSaisie = saisie.split(" ");
    for (let i = 0; i <= motsRef.length - motsSaisie.length; i++) {
        const bloc = motsRef.slice(i, i + motsSaisie.length).join(" ");
        if (distanceLevenshtein(bloc, saisie) <= tolerance) {
            return true;
        }
    }
    return false;
}

startBtn.addEventListener("click", async (e) => {
    const theme = themeInput.value.trim();
    if (theme === "") {
        return alert("Veuillez saisir un artiste ou un genre musical");
    }
    searchMode = document.querySelector('input[name="search-mode"]:checked').value;
    const url = searchMode === "artist"
        ? `https://itunes.apple.com/search?term=${encodeURIComponent(theme)}&media=music&entity=song&attribute=artistTerm&limit=50`
        : `https://itunes.apple.com/search?term=${encodeURIComponent(theme)}&media=music&entity=song&country=FR&limit=50`;
    guessInput.placeholder = searchMode === "artist" ? "Titre du morceau..." : "Titre ou artiste...";
    try {
        const reponse = await fetch(url);
        if (!reponse.ok) {
            throw new Error(`Erreur HTTP : ${reponse.status}`);
        }
        const req = await reponse.json();
        const avecAudio = req.results.filter((track) => track.previewUrl);
        if (avecAudio.length === 0) {
            return alert("Aucune correspondance !");
        }
        tabMusic = avecAudio.filter((track) => !musiquesVues.includes(track.trackId));
        if (tabMusic.length === 0) {
            // Si tous les morceaux de cette recherche ont déjà été joués, on réinitialise leur cache
            const idsRecherche = avecAudio.map((track) => track.trackId);
            musiquesVues = musiquesVues.filter((id) => !idsRecherche.includes(id));
            localStorage.setItem("musiquesVues", JSON.stringify(musiquesVues));
            tabMusic = avecAudio;
        }
        tabMusic = tabMusic.sort(() => Math.random() - 0.5);
        tabMusic = tabMusic.slice(0, 10);
        totalQuestion.textContent = tabMusic.length;
        ecranSetup.classList.add("hidden");
        appContainer.classList.add("in-game");
        ecranGame.classList.remove("hidden");
        homeBtn.classList.remove("hidden");
        scoreBadge.classList.remove("hidden");
        historySection.classList.remove("hidden");
        chargerMorceau();
    } catch (error) {
        console.error(error);
    }
})

function chargerMorceau() {
    guessInput.disabled = false
    guessInput.focus()
    skipBtn.classList.remove("hidden");
    guessInput.value = "";
    feedbackMsg.textContent = "";
    nextBtn.classList.add("hidden");
    const morceau = tabMusic[idMusic];
    if (!musiquesVues.includes(morceau.trackId)) {
        musiquesVues.push(morceau.trackId);
        localStorage.setItem("musiquesVues", JSON.stringify(musiquesVues));
    }
    coverAlbum.style.transition = "none";
    coverAlbum.classList.add("blurred");
    coverAlbum.src = morceau.artworkUrl100;
    void coverAlbum.offsetWidth;
    coverAlbum.style.transition = "";
    if (waveInst) {
        waveInst.destroy();
    }
    waveInst = WaveSurfer.create({
        container: waveForm,
        waveColor: "#94a3b8",
        progressColor: "#8b5cf6",
        height: 80,
        url: morceau.previewUrl
    })
    waveInst.on("ready", () => { waveInst.play(); lancerTimer() });
    playBtn.textContent = "⏸";

}

playBtn.addEventListener("click", (e) => {
    if (!waveInst) {
        return
    }
    waveInst.playPause();
    if (waveInst.isPlaying()) {
        playBtn.textContent = "⏸"
    } else {
        playBtn.textContent = "▶"
    }
})

function lancerTimer() {
    if (timer) {
        clearInterval(timer);
    }
    const dureeMax = 30;
    let dureeRestante = dureeMax;
    barTimer.style.width = "100%";
    timer = setInterval(() => {
        if (waveInst.isPlaying()) {
            dureeRestante -= 0.1;
            const prc = (dureeRestante / dureeMax) * 100;
            barTimer.style.width = prc + "%";
            if (dureeRestante <= 0) {
                skipBtn.classList.add("hidden")
                guessInput.disabled = true
                clearInterval(timer);
                waveInst.pause();
                coverAlbum.classList.remove("blurred");
                const musicAct = tabMusic[idMusic]
                feedbackMsg.textContent = `Temps écoulé ! C'était ${musicAct.trackName} de ${musicAct.artistName}`
                ajouterAHistorique(musicAct, false);
                nextBtn.classList.remove("hidden");
            }
        }
    }, 100);
}

function ajouterAHistorique(morceau, trouve) {
    const li = document.createElement("li");
    li.className = "history-item";

    const img = document.createElement("img");
    img.src = morceau.artworkUrl100;
    img.alt = morceau.trackName;
    img.className = "history-thumb";

    const texte = document.createElement("span");
    const icone = trouve ? "✅" : "❌";
    texte.textContent = `${icone} ${morceau.trackName} — ${morceau.artistName}`;

    li.appendChild(img);
    li.appendChild(texte);
    historyList.prepend(li);
}

function mancheGagner() {
    const titre = tabMusic[idMusic];
    skipBtn.classList.add("hidden");
    clearInterval(timer);
    scorePlayer += 1;
    score.textContent = scorePlayer;
    coverAlbum.classList.remove("blurred");
    feedbackMsg.textContent = `Bravo ! Tu as bien trouvé ${titre.trackName} de ${titre.artistName}`;
    ajouterAHistorique(titre, true);
    confetti({ particleCount: 100, spread: 70 })
    nextBtn.classList.remove("hidden");
    guessInput.disabled = true

}

guessForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const saisie = normaliser(guessInput.value);
    const themeChoisi = normaliser(themeInput.value);
    if (saisie.length < 2 || "") {
        return
    }
    guessInput.value = "";
    const titre = tabMusic[idMusic];
    const titreTrack = normaliser(titre.trackName);
    const titreArtiste = normaliser(titre.artistName);

    if (monIncludes(titreTrack, saisie)) {
        mancheGagner()
    } else if (monIncludes(titreArtiste, saisie) && searchMode === "genre") {
        mancheGagner()
    } else if (monIncludes(titreArtiste, saisie)) {
        feedbackMsg.textContent = `Tu as choisi(e) ${titre.artistName} au début, TROUVE LE TITRE !`

    } else {
        feedbackMsg.textContent = "Raté, essaie encore !"
    }
})

skipBtn.addEventListener("click", () => {
    clearInterval(timer);
    if (waveInst) {
        waveInst.pause();
        const titre = tabMusic[idMusic];
        coverAlbum.classList.remove("blurred");
        feedbackMsg.textContent = `Dommage ! C'était ${titre.trackName} de ${titre.artistName}`;
        ajouterAHistorique(titre, false);
        guessInput.disabled = true;
        skipBtn.classList.add("hidden");
        nextBtn.classList.remove("hidden")
    };

})

homeBtn.addEventListener("click", () => {
    location.reload();
});

nextBtn.addEventListener("click", () => {
    idMusic++;
    if (idMusic < tabMusic.length) {
        chargerMorceau();
    } else {
        if (waveInst) { waveInst.pause() };
        clearInterval(timer);
        ecranGame.innerHTML = `Partie terminée ! </br> Ton score : ${scorePlayer}/${tabMusic.length} </br></br> <button id="replay-btn" class="btn btn-primary">Rejouer</button>`
        const replayBtn = document.getElementById("replay-btn");
        replayBtn.addEventListener("click", () => { location.reload() })
        confetti();
    }
})




