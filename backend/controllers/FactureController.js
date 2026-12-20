const Facture = require("../models/FactureModel");
const Commande = require("../models/Commande");
const CommandeItem = require("../models/CommandeItem");
const Pneu = require("../models/PneuModel");
const Marque = require("../models/MarqueModel");
const PDFDocument = require("pdfkit");
const { User } = require("../models/associations");

// ========================================
// CHARGER UN DOCUMENT PROFORMA AVEC SA COMMANDE ET SES ARTICLES
// ========================================

const chargerFacture = (commandeId) =>
    Facture.findOne({
        where: { commandeId },
        include: [
            {
                model: Commande,
                as: "commande",
                include: [
                    {
                        model: CommandeItem,
                        as: "items",
                        include: [
                            {
                                model: Pneu,
                                as: "pneu",
                                include: [
                                    { model: Marque, as: "marque" }
                                ]
                            }
                        ]
                    }
                ]
            }
        ]
    });

// ========================================
// CONTRÔLE D'ACCÈS
// Client propriétaire ou administrateur
// ========================================

const peutAccederFacture = async (req, facture) => {
    if (
        facture.commande &&
        facture.commande.userId === req.userId
    ) {
        return true;
    }

    const user = await User.findByPk(req.userId, {
        attributes: ["role"]
    });

    return Boolean(user && user.role === "admin");
};

// ========================================
// RÉCUPÉRER LE DOCUMENT PROFORMA PAR COMMANDE
// ========================================

const getFactureByCommandeId = async (req, res) => {
    try {
        const { commandeId } = req.params;

        const facture = await chargerFacture(commandeId);

        if (
            !facture ||
            !(await peutAccederFacture(req, facture))
        ) {
            return res.status(404).json({
                success: false,
                message: "Document introuvable."
            });
        }

        return res.status(200).json({
            success: true,
            facture
        });
    } catch (error) {
        console.error(
            "Erreur récupération du document proforma :",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Impossible de récupérer le document."
        });
    }
};

// ========================================
// DESSINER LE CONTENU DU BON DE COMMANDE / PROFORMA
// Utilisé pour le téléchargement et l'e-mail
// ========================================

const dessinerFacture = (doc, facture) => {
    const commande = facture.commande;

    // ========================================
    // EN-TÊTE
    // ========================================

    doc
        .fontSize(24)
        .font("Helvetica-Bold")
        .text("LANDOLSI TIRES", {
            align: "center"
        });

    doc
        .moveDown(0.3)
        .fontSize(11)
        .font("Helvetica")
        .text("Vente de pneumatiques", {
            align: "center"
        });

    doc.moveDown();

    doc
        .fontSize(16)
        .font("Helvetica-Bold")
        .text("BON DE COMMANDE / FACTURE PROFORMA", 50, doc.y, {
            width: 495,
            align: "center"
        });

    doc.moveDown(1.2);

    // ========================================
    // INFORMATIONS DU DOCUMENT
    // ========================================

    doc
        .fontSize(11)
        .font("Helvetica-Bold")
        .text(`N° Proforma : ${facture.numeroFacture}`);

    const dateDocument = facture.dateFacture
        ? new Date(facture.dateFacture).toLocaleDateString("fr-FR")
        : new Date().toLocaleDateString("fr-FR");

    doc
        .font("Helvetica")
        .text(`Date d'émission : ${dateDocument}`);

    doc.moveDown(1.5);

    // ========================================
    // INFORMATIONS CLIENT
    // ========================================

    doc
        .fontSize(14)
        .font("Helvetica-Bold")
        .text("INFORMATIONS CLIENT");

    doc.moveDown(0.4);

    doc
        .fontSize(11)
        .font("Helvetica")
        .text(`Nom : ${commande.nom || ""} ${commande.prenom || ""}`);

    if (commande.telephone) {
        doc.text(`Téléphone : ${commande.telephone}`);
    }

    const adresse = [
        commande.adresse,
        commande.ville,
        commande.codePostal
    ].filter(Boolean).join(", ");

    if (adresse) {
        doc.text(`Adresse : ${adresse}`);
    }

    doc.moveDown(1.5);

    // ========================================
    // DÉTAILS DE LA COMMANDE
    // ========================================

    doc
        .fontSize(14)
        .font("Helvetica-Bold")
        .text("DÉTAILS DE LA COMMANDE");

    doc.moveDown(0.7);

    const colX = {
        designation: 50,
        dimension: 225,
        quantite: 325,
        prix: 385,
        total: 465
    };

    const tableTop = doc.y;

    // En-tête du tableau
    doc
        .fontSize(9)
        .font("Helvetica-Bold");

    doc.text("Désignation", colX.designation, tableTop, {
        width: 165
    });

    doc.text("Dimension", colX.dimension, tableTop, {
        width: 90
    });

    doc.text("Qté", colX.quantite, tableTop, {
        width: 40,
        align: "center"
    });

    doc.text("P.U.", colX.prix, tableTop, {
        width: 60,
        align: "right"
    });

    doc.text("Total", colX.total, tableTop, {
        width: 80,
        align: "right"
    });

    doc.moveDown(0.8);

    doc
        .moveTo(50, doc.y)
        .lineTo(545, doc.y)
        .stroke();

    doc.moveDown(0.7);

    // ========================================
    // ARTICLES
    // ========================================

    for (const item of commande.items || []) {
        const pneu = item.pneu;

        if (!pneu) {
            continue;
        }

        const marque = pneu.marque
            ? pneu.marque.nom
            : "";

        const designation = `${marque} ${pneu.modele || ""}`.trim();

        const prixUnitaire = Number(item.prix) || 0;
        const quantite = Number(item.quantite) || 0;
        const totalItem = quantite * prixUnitaire;

        const ligneY = doc.y;

        doc
            .fontSize(9)
            .font("Helvetica");

        doc.text(
            designation,
            colX.designation,
            ligneY,
            { width: 165 }
        );

        doc.text(
            pneu.dimension || "",
            colX.dimension,
            ligneY,
            { width: 90 }
        );

        doc.text(
            String(quantite),
            colX.quantite,
            ligneY,
            {
                width: 40,
                align: "center"
            }
        );

        doc.text(
            `${prixUnitaire.toFixed(2)} DT`,
            colX.prix,
            ligneY,
            {
                width: 60,
                align: "right"
            }
        );

        doc.text(
            `${totalItem.toFixed(2)} DT`,
            colX.total,
            ligneY,
            {
                width: 80,
                align: "right"
            }
        );

        doc.moveDown(1.2);

        doc
            .moveTo(50, doc.y)
            .lineTo(545, doc.y)
            .stroke();

        doc.moveDown(0.7);
    }

    // ========================================
    // RÉCAPITULATIF DE LA COMMANDE
    // ========================================

    doc.moveDown(0.8);

    doc
        .moveTo(50, doc.y)
        .lineTo(545, doc.y)
        .stroke();

    doc.moveDown(0.8);

    const sousTotal = Number(
        commande.sousTotal ??
        (commande.items || []).reduce(
            (sum, item) =>
                sum +
                (Number(item.quantite) || 0) *
                (Number(item.prix) || 0),
            0
        )
    );

    const remisePourcentage = Number(
        commande.remisePourcentage || 0
    );

    const remiseMontant = Number(
        commande.remiseMontant ??
        (sousTotal * remisePourcentage / 100)
    );

    const totalFinal = Number(commande.total) || 0;

    doc
        .fontSize(11)
        .font("Helvetica")
        .text(
            `Sous-total : ${sousTotal.toFixed(2)} DT`,
            300,
            doc.y,
            {
                width: 245,
                align: "right"
            }
        );

    doc.moveDown(0.5);

    if (remiseMontant > 0) {
        doc
            .fontSize(11)
            .font("Helvetica")
            .text(
                `Remise (${remisePourcentage} %) : -${remiseMontant.toFixed(2)} DT`,
                300,
                doc.y,
                {
                    width: 245,
                    align: "right"
                }
            );

        doc.moveDown(0.5);
    }

    doc
        .fontSize(15)
        .font("Helvetica-Bold")
        .text(
            `TOTAL DE LA COMMANDE : ${totalFinal.toFixed(2)} DT`,
            250,
            doc.y,
            {
                width: 295,
                align: "right"
            }
        );

    doc.moveDown(1.5);

    // ========================================
    // STATUT DE LA COMMANDE
    // ========================================

    doc
        .fontSize(11)
        .font("Helvetica-Bold")
        .text(
            `Statut de la commande : ${commande.statut || ""}`,
            50,
            doc.y,
            {
                width: 495,
                align: "left"
            }
        );

    doc.moveDown(1.5);

    // ========================================
    // MODALITÉS DE RETRAIT ET DE PAIEMENT
    // ========================================

    doc
        .fontSize(10)
        .font("Helvetica")
        .text(
            "La commande sera récupérée directement au point de vente LANDOLSI TIRES.",
            50,
            doc.y,
            {
                width: 495,
                align: "center"
            }
        );

    doc.moveDown(0.5);

    doc.text(
        "Le paiement sera effectué au point de vente lors du retrait de la commande.",
        50,
        doc.y,
        {
            width: 495,
            align: "center"
        }
    );

    doc.moveDown(1);

    // ========================================
    // MENTION PROFORMA
    // ========================================

    doc
        .fontSize(9)
        .font("Helvetica-Bold")
        .text(
            "Document provisoire – ne constitue pas une facture définitive.",
            50,
            doc.y,
            {
                width: 495,
                align: "center"
            }
        );

    doc.moveDown(0.7);

    doc
        .fontSize(10)
        .font("Helvetica")
        .text(
            "Merci pour votre confiance !",
            50,
            doc.y,
            {
                width: 495,
                align: "center"
            }
        );
};

// ========================================
// GÉNÉRER LE PDF EN MÉMOIRE
// Utilisé comme pièce jointe d'e-mail
// ========================================

const genererFacturePdfBuffer = (facture) =>
    new Promise((resolve, reject) => {
        const doc = new PDFDocument({
            size: "A4",
            margin: 50
        });

        const chunks = [];

        doc.on("data", (chunk) => {
            chunks.push(chunk);
        });

        doc.on("end", () => {
            resolve(Buffer.concat(chunks));
        });

        doc.on("error", reject);

        try {
            dessinerFacture(doc, facture);
            doc.end();
        } catch (error) {
            reject(error);
        }
    });

// ========================================
// TÉLÉCHARGER LE PDF DU BON DE COMMANDE / PROFORMA
// ========================================

const generateFacturePDF = async (req, res) => {
    try {
        const { commandeId } = req.params;

        const facture = await chargerFacture(commandeId);

        if (
            !facture ||
            !(await peutAccederFacture(req, facture))
        ) {
            return res.status(404).json({
                success: false,
                message: "Document introuvable."
            });
        }

        const pdf = await genererFacturePdfBuffer(facture);

        res.setHeader(
            "Content-Type",
            "application/pdf"
        );

        res.setHeader(
            "Content-Disposition",
            `attachment; filename="Proforma-${facture.numeroFacture}.pdf"`
        );

        return res.send(pdf);
    } catch (error) {
        console.error(
            "Erreur génération PDF proforma :",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Impossible de générer le document PDF."
        });
    }
};

// ========================================
// EXPORTER LES FONCTIONS
// Les anciens noms sont conservés pour compatibilité
// ========================================

module.exports = {
    getFactureByCommandeId,
    generateFacturePDF,
    chargerFacture,
    genererFacturePdfBuffer
};