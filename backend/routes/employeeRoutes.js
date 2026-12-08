const express = require("express");
const {
  createEmployee,
  claimEmployee,
  deactivateEmployee,
  listEmployees,
  updateEmployee
} = require("../controllers/employeeController");
const { authorize, protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(protect, authorize("manager"));
router.route("/")
  .get(listEmployees)
  .post(createEmployee);
router.patch("/:id/claim", claimEmployee);
router.patch("/:id", updateEmployee);
router.delete("/:id", deactivateEmployee);

module.exports = router;
