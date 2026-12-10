"use strict";
(() => {
  const form = document.getElementById("sample-inspection");
  const rail = document.getElementById("fleet-tour");
  const status = document.getElementById("inspection-status");
  if (!form || !rail || !status) return;
  const field = (selector) => rail.querySelector(selector);
  const review = document.getElementById("sample-review");
  const assignment = document.getElementById("sample-assignment");

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const minimum = Math.min(...["inner", "center", "outer"].map((position) => Number(values.get(position))));
    const pressure = values.get("pressure");
    field("[data-inspection-tread]").textContent = minimum + "/32 in";
    field("[data-inspection-pressure]").textContent = pressure === "" ? "Not recorded" : pressure + " PSI";
    field("[data-inspection-ana]").textContent = pressure === ""
      ? "Lowest tread was " + minimum + "/32 in. No pressure reading was recorded."
      : "Lowest tread was " + minimum + "/32 in. Recorded pressure: " + pressure + " PSI.";
    field("[data-review-state]").textContent = "Needs review";
    field("[data-review-note]").textContent = pressure === ""
      ? "Pressure was not recorded. Follow up with the shop."
      : "Review the new readings. This is not a clearance decision.";
    review.disabled = false;
    review.textContent = "Mark reviewed";
    status.textContent = "Sample #105 updated. Nothing was uploaded or saved.";
  });

  review.addEventListener("click", () => {
    field("[data-review-state]").textContent = "Reviewed";
    review.textContent = "Reviewed";
    review.disabled = true;
    status.textContent = "Sample #105 reviewed. The shop follow-up stays open.";
  });

  assignment.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!assignment.reportValidity()) return;
    const select = assignment.querySelector("select");
    field("[data-assignment-state]").textContent = "Assigned to " + select.value;
    status.textContent = "Sample follow-up assigned to " + select.value + ". No notification was sent.";
  });
})();
