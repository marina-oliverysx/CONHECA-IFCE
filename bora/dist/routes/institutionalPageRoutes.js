"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const institutionalPageController_js_1 = require("../controllers/institutionalPageController.js");
const institutionalPageRoutes = (0, express_1.Router)();
institutionalPageRoutes.get("/", institutionalPageController_js_1.listInstitutionalPages);
institutionalPageRoutes.get("/:slug", institutionalPageController_js_1.getInstitutionalPageBySlug);
exports.default = institutionalPageRoutes;
