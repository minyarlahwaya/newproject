const rateLimit = require("express-rate-limit");

const message = (texte) => ({ success: false, message: texte });

// Les limiteurs sont désactivés pendant les tests automatisés (NODE_ENV=test)
const enTest = () => process.env.NODE_ENV === "test";

// Connexion, inscription, MFA : 10 requêtes par minute et par adresse IP
const authLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    skip: enTest,
    message: message("Trop de tentatives. Réessayez dans une minute.")
});

// Réinitialisation du mot de passe : 5 requêtes par minute et par adresse IP
const resetLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    skip: enTest,
    message: message("Trop de demandes de réinitialisation. Réessayez dans une minute.")
});

// Limite générale de l'API : 300 requêtes par minute et par adresse IP
// (le contrôle de santé /health n'est pas limité)
const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => enTest() || req.path === "/health",
    message: message("Trop de requêtes. Réessayez dans une minute.")
});

module.exports = { authLimiter, resetLimiter, apiLimiter };
