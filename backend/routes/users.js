var express = require('express');
var router = express.Router();
const userController = require("../controllers/UserControllers");
const registerValidation = require("../middleware/inscription");
const requireAuth = require("../middleware/requireAuth")
const requireAdmin = require("../middleware/requireAdmin");



const { authLimiter, resetLimiter } = require("../middleware/authRateLimit");
router.post("/register",authLimiter,registerValidation,userController.signup);
router.post("/login",authLimiter,userController.login_post );
router.post("/login/mfa",authLimiter,userController.login_mfa );
router.post("/logout",userController.logout );

// Double authentification (application Authenticator)
router.get("/mfa/status",requireAuth,userController.mfaStatus );
router.post("/mfa/setup",requireAuth,userController.mfaSetup );
router.post("/mfa/enable",requireAuth,authLimiter,userController.mfaEnable );
router.post("/mfa/disable",requireAuth,authLimiter,userController.mfaDisable );
router.post("/mfa/recovery-codes",requireAuth,userController.mfaRegenerateRecoveryCodes );
router.get("/getprofile",requireAuth,userController.getProfile );
router.put("/updateprofile",requireAuth,userController.updateProfile);
router.post("/forgot-password", resetLimiter, userController.ForgotPassword);
console.log("✅ users.js chargé");
router.post("/verify-reset-code", resetLimiter, userController.VerifyResetCode);
router.post("/reset-password", resetLimiter, userController.ResetPassword);

// =====================================
// ROUTES ADMIN - UTILISATEURS
// =====================================

// Voir tous les utilisateurs
router.get(
    "/admin",
    requireAdmin,
    userController.getAllUsers
);

// Activer / désactiver un utilisateur
router.put(
    "/admin/:id/status",
    requireAdmin,
    userController.toggleUserStatus
);

// Réinitialiser la double authentification d'un utilisateur
router.put(
    "/admin/:id/mfa/reset",
    requireAdmin,
    userController.resetUserMfa
);

// Supprimer un utilisateur
router.delete(
    "/admin/:id",
    requireAdmin,
    userController.deleteUser
);




module.exports = router;

