"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const searchController_js_1 = require("../controllers/searchController.js");
const searchRoutes = (0, express_1.Router)();
searchRoutes.get("/", searchController_js_1.searchPublicContent);
exports.default = searchRoutes;
