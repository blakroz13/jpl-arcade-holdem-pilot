const release = Object.freeze({ title: "Heads-Up Challenge", version: "0.1.2" })

for (const footer of document.querySelectorAll('[data-release-version]')) {
  footer.textContent = release.title + ' · v' + release.version
}
