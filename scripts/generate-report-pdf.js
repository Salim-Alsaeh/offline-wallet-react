const fs = require("fs")
const path = require("path")
const puppeteer = require("puppeteer-core")

const reportPath = path.join(process.cwd(), "report", "report.html")
const pdfPath = path.join(process.cwd(), "report", "report.pdf")

async function main() {
  if (!fs.existsSync(reportPath)) {
    throw new Error("report/report.html not found. Run npm run report first.")
  }

  const chromiumPaths = ["/usr/bin/chromium-browser", "/usr/bin/chromium"]
  const executablePath = chromiumPaths.find((candidate) => fs.existsSync(candidate))
  if (!executablePath) {
    throw new Error("Chromium not found in container. Ensure chromium is installed.")
  }

  const browser = await puppeteer.launch({
    executablePath,
    args: ["--no-sandbox", "--disable-setuid-sandbox"]
  })

  const page = await browser.newPage()
  await page.goto(`file://${reportPath}`, { waitUntil: "networkidle0" })
  await new Promise((resolve) => setTimeout(resolve, 2000))
  await page.pdf({
    path: pdfPath,
    format: "A4",
    printBackground: true,
    margin: { top: "16mm", bottom: "16mm", left: "12mm", right: "12mm" }
  })
  await browser.close()

  console.log("PDF generated:", pdfPath)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
