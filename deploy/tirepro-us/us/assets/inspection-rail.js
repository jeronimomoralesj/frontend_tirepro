"use strict";
(() => {
  const form = document.getElementById("sample-inspection");
  if (!form) return;
  const rail = document.getElementById("fleet-tour");
  const status = document.getElementById("inspection-status");
  const treadDisplay = rail.querySelector("[data-inspection-tread]");
  const pressureDisplay = rail.querySelector("[data-inspection-pressure]");
  const anaDisplay = rail.querySelector("[data-inspection-ana]");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const minimum = Math.min(...["inner", "center", "outer"].map((position) => Number(values.get(position))));
    const pressure = values.get("pressure");
    treadDisplay.textContent = minimum + "/32 in";
    pressureDisplay.textContent = pressure === "" ? "Missing" : pressure + " PSI";
    anaDisplay.textContent = pressure === ""
      ? "The lowest sample tread reading is " + minimum + "/32 in. Pressure wasn’t recorded; the sample finding is still awaiting review."
      : "The lowest sample tread reading is " + minimum + "/32 in and the recorded pressure is " + pressure + " PSI. A person still needs to review the sample finding.";
    status.textContent = "Sample #105 updated in Review and Ana. Nothing was uploaded or saved.";
  });
})();
