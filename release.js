const release = Object.freeze({ title: "Heads-Up Challenge", version: "0.2.0" })

for (const footer of document.querySelectorAll('[data-release-version]')) {
  footer.textContent = release.title + ' · v' + release.version
}
