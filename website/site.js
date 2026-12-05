(() => {
  "use strict";

  const menuButton = document.querySelector(".menu-toggle");
  const navigation = document.getElementById("primary-nav");
  const buildStatus = document.getElementById("build-status");
  const year = document.getElementById("copyright-year");

  if (year) year.textContent = String(new Date().getFullYear());

  if (menuButton && navigation) {
    menuButton.addEventListener("click", () => {
      const isOpen = menuButton.getAttribute("aria-expanded") === "true";
      menuButton.setAttribute("aria-expanded", String(!isOpen));
      menuButton.setAttribute("aria-label", isOpen ? "Open navigation" : "Close navigation");
      navigation.classList.toggle("is-open", !isOpen);
    });

    navigation.addEventListener("click", (event) => {
      if (event.target instanceof Element && event.target.closest("a")) {
        menuButton.setAttribute("aria-expanded", "false");
        menuButton.setAttribute("aria-label", "Open navigation");
        navigation.classList.remove("is-open");
      }
    });
  }

  const formatBytes = (bytes) => {
    if (!Number.isFinite(bytes) || bytes <= 0) return "See download";
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const formatDate = (value) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
  };

  fetch(`download/latest.json?ts=${Date.now()}`, { cache: "no-store" })
    .then((response) => {
      if (!response.ok) throw new Error(`Build metadata returned ${response.status}`);
      return response.json();
    })
    .then((build) => {
      const version = document.getElementById("build-version");
      const channel = document.getElementById("build-channel");
      const size = document.getElementById("build-size");
      const checksum = document.getElementById("build-sha");
      const downloads = document.querySelectorAll("[data-download]");
      if (version) version.textContent = build.version ? `v${build.version}` : "Latest";
      if (channel) channel.textContent = build.channel || "Android";
      if (size) size.textContent = formatBytes(build.sizeBytes);
      if (checksum) checksum.textContent = build.sha256 || "Not available";

      downloads.forEach((link) => {
        if (build.available) {
          link.setAttribute("href", `download/latest.apk?v=${encodeURIComponent(build.commit || build.version || "latest")}`);
        } else {
          link.removeAttribute("href");
          link.setAttribute("aria-disabled", "true");
          link.textContent = "APK build not available yet";
        }
      });

      if (buildStatus) {
        const date = formatDate(build.builtAt);
        buildStatus.textContent = build.available
          ? `v${build.version || "latest"}${date ? ` · built ${date}` : ""}`
          : "APK is not available in this preview";
      }
    })
    .catch((error) => {
      console.warn("Could not load the latest APK metadata:", error);
      if (buildStatus) buildStatus.textContent = "Latest APK · build details unavailable";
      const checksum = document.getElementById("build-sha");
      if (checksum) checksum.textContent = "Unavailable";
      const version = document.getElementById("build-version");
      if (version) version.textContent = "Latest";
      const channel = document.getElementById("build-channel");
      if (channel) channel.textContent = "Android";
      const size = document.getElementById("build-size");
      if (size) size.textContent = "See download";
    });
})();
