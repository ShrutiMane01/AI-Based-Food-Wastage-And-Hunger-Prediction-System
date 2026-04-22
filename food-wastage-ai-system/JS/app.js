const firebaseConfig = {
  apiKey: "AIzaSyBCkfCE0X61dGzZb7-vxYWKD0QCOhiG4gU",
  authDomain: "ai-food-wastage-system.firebaseapp.com",
  databaseURL: "https://ai-food-wastage-system-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "ai-food-wastage-system",
  storageBucket: "ai-food-wastage-system.firebasestorage.app",
  messagingSenderId: "335608102718",
  appId: "1:335608102718:web:03907a28913599d352766f"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();

const role = localStorage.getItem("role");

if (document.body.dataset.page === "donor" && role !== "donor") {
  window.location.href = "../HTML/index.html";
}

if (document.body.dataset.page === "ngo" && role !== "ngo") {
  window.location.href = "../HTML/index.html";
}

if (document.body.dataset.page === "volunteer" && role !== "volunteer") {
  window.location.href = "../HTML/index.html";
}

if (document.body.dataset.page === "ngo-home" && role !== "ngo") {
  window.location.href = "../HTML/index.html";
}

if (document.body.dataset.page === "volunteer-home" && role !== "volunteer") {
  window.location.href = "../HTML/index.html";
}

const donorForm = document.getElementById("donorForm");

if (donorForm) {
  donorForm.addEventListener("submit", function (event) {
    event.preventDefault();

    const food = document.getElementById("foodType").value;
    const quantity = document.getElementById("quantity").value;
    const location = document.getElementById("location").value;
    const time = document.getElementById("pickupTime").value;

    db.ref("donations").push({
      food,
      quantity,
      location,
      time,
      status: "Pending"
    }).then(function () {
      document.dispatchEvent(new CustomEvent("donation:submitted", {
        detail: { food, quantity, location, time }
      }));

      donorForm.reset();
    }).catch(function (error) {
      document.dispatchEvent(new CustomEvent("donation:submit-failed", {
        detail: { error }
      }));
    });
  });
}

if (document.body.dataset.page === "volunteer") {
  const board = document.getElementById("taskBoard");
  const volunteerLocation = getStoredRoleLocation("volunteer");
  const taskSummary = document.getElementById("taskSummary");
  const volunteerAddressSummary = document.getElementById("volunteerAddressSummary");
  const volunteerTaskCount = document.getElementById("volunteerTaskCount");
  const nearbyTaskCount = document.getElementById("nearbyTaskCount");

  if (volunteerAddressSummary) {
    if (volunteerLocation) {
      volunteerAddressSummary.innerHTML =
        "<strong>Volunteer Address</strong><span>" +
        escapeHtml([volunteerLocation.addressLine, volunteerLocation.taluka, volunteerLocation.district].filter(Boolean).join(", ")) +
        "</span>";
    } else {
      volunteerAddressSummary.innerHTML =
        "<strong>Volunteer Address</strong><span>No saved volunteer address found. Matching may be limited.</span>";
    }
  }

  db.ref("donations").on("value", function (snapshot) {
    const data = snapshot.val();
    let acceptedCount = 0;
    let matchedCount = 0;
    const tasks = [];

    board.innerHTML = "";

    if (!data) {
      board.innerHTML = "<div class='empty-state'>No tasks available right now.</div>";
      if (taskSummary) {
        taskSummary.textContent = "No accepted donations available right now.";
      }
      if (volunteerTaskCount) {
        volunteerTaskCount.textContent = "0";
      }
      if (nearbyTaskCount) {
        nearbyTaskCount.textContent = "0";
      }
      return;
    }

    for (const id in data) {
      const item = data[id];

      if (item.status !== "Accepted") {
        continue;
      }

      acceptedCount++;

      const recommendation = getAddressRecommendation(item.location || "", volunteerLocation);
      if (recommendation.level === "low") {
        continue;
      }

      matchedCount++;
      tasks.push({
        id,
        food: item.food || "Food donation",
        quantity: item.quantity || "Not specified",
        location: item.location || "Location unavailable",
        time: item.time || "",
        recommendation
      });
    }

    tasks.sort(function (a, b) {
      const recommendationOrder = { high: 0, medium: 1, low: 2 };
      if (recommendationOrder[a.recommendation.level] !== recommendationOrder[b.recommendation.level]) {
        return recommendationOrder[a.recommendation.level] - recommendationOrder[b.recommendation.level];
      }

      return new Date(b.time) - new Date(a.time);
    });

    if (volunteerTaskCount) {
      volunteerTaskCount.textContent = String(acceptedCount);
    }

    if (nearbyTaskCount) {
      nearbyTaskCount.textContent = String(matchedCount);
    }

    if (taskSummary) {
      taskSummary.textContent = matchedCount
        ? matchedCount + " accepted donations match your volunteer address."
        : acceptedCount
          ? "Accepted donations exist, but none currently match your volunteer address."
          : "No accepted donations available right now.";
    }

    if (!tasks.length) {
      board.innerHTML = "<div class='empty-state'>No accepted donations are currently matched to your volunteer address.</div>";
      return;
    }

    board.innerHTML = tasks.map(function (item) {
      return `
        <article class="task-card volunteer-task-card fade-in">
          <div class="ngo-card-top">
            <span class="ngo-match-badge recommendation-${item.recommendation.level}">${item.recommendation.label}</span>
            <span class="ngo-status-badge status-accepted">Accepted</span>
          </div>

          <h3>${escapeHtml(item.food)}</h3>

          <div class="ngo-card-grid">
            <div class="ngo-card-detail">
              <span>Quantity</span>
              <strong>${escapeHtml(item.quantity)}</strong>
            </div>
            <div class="ngo-card-detail">
              <span>Location</span>
              <strong>${escapeHtml(item.location)}</strong>
            </div>
            <div class="ngo-card-detail">
              <span>Prepared Time</span>
              <strong>${item.time ? new Date(item.time).toLocaleString() : "Not available"}</strong>
            </div>
            <div class="ngo-card-detail">
              <span>Pickup Match</span>
              <strong>${item.recommendation.label}</strong>
            </div>
          </div>

          <div class="ngo-card-footer">
            <p>${item.recommendation.message}</p>
            <button onclick="acceptTask('${item.id}')" class="btn btn-primary">Mark Picked</button>
          </div>
        </article>
      `;
    }).join("");
  });
}

function acceptByNGO(id) {
  const ngoLocation = getStoredRoleLocation("ngo");
  const acceptedByNgoLabel = ngoLocation
    ? [ngoLocation.addressLine, ngoLocation.taluka, ngoLocation.district].filter(Boolean).join(", ")
    : "";
  const acceptedByNgoKey = getLocationKey(ngoLocation);

  db.ref("donations/" + id).update({
    status: "Accepted",
    acceptedByNgoAddress: ngoLocation || null,
    acceptedByNgoLabel: acceptedByNgoLabel,
    acceptedByNgoKey: acceptedByNgoKey
  });
}

function acceptTask(id) {
  db.ref("donations/" + id).once("value").then(function (snapshot) {
    const donation = snapshot.val();
    if (!donation) {
      return;
    }

    const volunteerLocation = getStoredRoleLocation("volunteer");
    const volunteerLabel = volunteerLocation
      ? [volunteerLocation.addressLine, volunteerLocation.taluka, volunteerLocation.district].filter(Boolean).join(", ")
      : "Volunteer address unavailable";

    const updates = {
      status: "Picked",
      pickedAt: new Date().toISOString(),
      pickedByVolunteerAddress: volunteerLocation || null,
      pickedByVolunteerLabel: volunteerLabel
    };

    const updatePromises = [db.ref("donations/" + id).update(updates)];

    if (donation.acceptedByNgoKey) {
      updatePromises.push(
        db.ref("ngoNotifications/" + donation.acceptedByNgoKey).push({
          donationId: id,
          title: "Donation picked up",
          message: (donation.food || "A donation") + " was picked up by a volunteer from " + volunteerLabel + ".",
          createdAt: new Date().toISOString(),
          volunteerAddress: volunteerLocation || null,
          volunteerLabel: volunteerLabel
        })
      );
    }

    return Promise.all(updatePromises);
  });
}

function login(roleName, location) {
  localStorage.setItem("role", roleName);

  if (location) {
    const normalizedLocation = typeof location === "string"
      ? {
          addressLine: location,
          taluka: "",
          district: ""
        }
      : location;
    const locationLabel = [normalizedLocation.addressLine, normalizedLocation.taluka, normalizedLocation.district]
      .filter(Boolean)
      .join(", ");

    localStorage.setItem("userLocation", JSON.stringify(normalizedLocation));
    localStorage.setItem("userLocationLabel", locationLabel);
    localStorage.setItem(roleName + "Location", JSON.stringify(normalizedLocation));
    localStorage.setItem(roleName + "LocationLabel", locationLabel);
  }

  if (roleName === "donor") {
    window.location.href = "donor-home.html";
  }

  if (roleName === "ngo") {
    window.location.href = "ngo-home.html";
  }

  if (roleName === "volunteer") {
    window.location.href = "volunteer-home.html";
  }
}

function logout() {
  localStorage.removeItem("role");
  window.location.href = "/HTML/index.html";
}

function getStoredRoleLocation(roleName) {
  try {
    const raw = localStorage.getItem(roleName + "Location");
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
}

function getLocationKey(location) {
  if (!location) {
    return "";
  }

  return [location.addressLine, location.taluka, location.district]
    .filter(Boolean)
    .join("|")
    .toLowerCase()
    .replace(/[^a-z0-9|]/g, "-");
}

function getAddressRecommendation(targetLocation, savedLocation) {
  if (!savedLocation) {
    return {
      level: "low",
      label: "Address not set",
      message: "Your saved address is not available yet."
    };
  }

  const locationText = normalizeText(targetLocation);
  const district = normalizeText(savedLocation.district || "");
  const taluka = normalizeText(savedLocation.taluka || "");
  const addressLine = normalizeText(savedLocation.addressLine || "");
  const addressTokens = addressLine.split(" ").filter(function (token) {
    return token.length >= 4;
  });
  const districtMatch = district && locationText.includes(district);
  const talukaMatch = taluka && locationText.includes(taluka);
  const addressMatch = addressTokens.some(function (token) {
    return locationText.includes(token);
  });

  if ((districtMatch && talukaMatch) || (districtMatch && addressMatch) || (talukaMatch && addressMatch)) {
    return {
      level: "high",
      label: "Highly Recommended",
      message: "This accepted donation closely matches your saved address."
    };
  }

  if (districtMatch || talukaMatch || addressMatch) {
    return {
      level: "medium",
      label: "Address Match",
      message: "This accepted donation partially matches your saved address."
    };
  }

  return {
    level: "low",
    label: "General Match",
    message: "This accepted donation does not closely match your saved address."
  };
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
