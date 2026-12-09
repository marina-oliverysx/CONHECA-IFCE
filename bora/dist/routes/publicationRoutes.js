"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const publicationController_js_1 = require("../controllers/publicationController.js");
const publicationRoutes = (0, express_1.Router)();
publicationRoutes.get("/", publicationController_js_1.listPublishedPublications);
publicationRoutes.get("/:id", publicationController_js_1.getPublishedPublicationById);
exports.default = publicationRoutes;
