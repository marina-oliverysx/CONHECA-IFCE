"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const courseController_js_1 = require("../controllers/courseController.js");
const courseRoutes = (0, express_1.Router)();
courseRoutes.get("/", courseController_js_1.listCourses);
courseRoutes.get("/:id", courseController_js_1.getCourseById);
exports.default = courseRoutes;
