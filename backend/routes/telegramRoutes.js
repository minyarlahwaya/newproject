
const express = require("express");
const router = express.Router();

const {
    envoyerReponseTelegram
} = require("../services/telegramService");

const {
    traiterMessageTelegram
} = require("../services/telegramPolling");

// Évite de traiter deux fois le même update Telegram.
const updatesTraites = new Set();

router.post("/webhook", async (req, res) => {
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
    const adminChatId = process.env.TELEGRAM_CHAT_ID;

    // Vérification du secret Webhook.
    if (
        !secret ||
        req.get("X-Telegram-Bot-Api-Secret-Token") !== secret
    ) {
        return res.status(404).json({
            success: false,
            message: "Introuvable"
        });
    }

    if (!adminChatId) {
        console.error("❌ TELEGRAM_CHAT_ID manquant.");
        return res.status(500).json({
            success: false,
            message: "Configuration Telegram incomplète."
        });
    }

    try {
        const update = req.body;
        const message = update?.message;

        // Ignorer les mises à jour qui ne contiennent pas de texte.
        if (!message?.text || !message?.chat?.id) {
            return res.status(200).json({
                success: true,
                message: "Mise à jour ignorée."
            });
        }

        const chatId = String(message.chat.id);

        // Autoriser uniquement l'administrateur.
        if (chatId !== String(adminChatId)) {
            return res.status(200).json({
                success: true,
                message: "Message ignoré."
            });
        }

        // Éviter les doublons.
        const updateId = update.update_id;

        if (updateId !== undefined) {
            if (updatesTraites.has(updateId)) {
                return res.status(200).json({
                    success: true,
                    message: "Mise à jour déjà traitée."
                });
            }

            updatesTraites.add(updateId);

            // Limiter la mémoire utilisée.
            if (updatesTraites.size > 1000) {
                const premierId = updatesTraites.values().next().value;
                updatesTraites.delete(premierId);
            }
        }

        const texte = message.text.trim();

        if (!texte) {
            return res.status(200).json({
                success: true,
                message: "Message vide."
            });
        }

        console.log("📩 Message reçu sur le Webhook Telegram.");

        try {
            // Appeler le véritable assistant Gemini.
            const reponse = await traiterMessageTelegram(texte);

            // Découper les réponses longues.
            const morceaux = reponse.match(/[\s\S]{1,3800}/g) || [
                "Aucune réponse disponible."
            ];

            for (const morceau of morceaux) {
                await envoyerReponseTelegram(chatId, morceau);
            }

        } catch (error) {
            console.error(
                "❌ Erreur traitement assistant Telegram :",
                error.response?.data || error.message
            );

            await envoyerReponseTelegram(
                chatId,
                "Une erreur est survenue pendant la recherche. Vérifie Gemini, le serveur et la base de données."
            );
        }

        return res.status(200).json({
            success: true,
            message: "Message traité."
        });

    } catch (error) {
        console.error(
            "❌ Erreur Webhook Telegram :",
            error.response?.data || error.message
        );

        return res.status(500).json({
            success: false,
            message: "Erreur lors du traitement du message."
        });
    }
});

module.exports = router;
