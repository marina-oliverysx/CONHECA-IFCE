"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const galleryController_js_1 = require("../controllers/galleryController.js");
const galleryRoutes = (0, express_1.Router)();
galleryRoutes.get("/", galleryController_js_1.listGalleryImages);
galleryRoutes.get("/:id", galleryController_js_1.getGalleryImageById);
exports.default = galleryRoutes;
