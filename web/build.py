"""Bundle the browser app into one portable, dependency-free HTML file."""
from pathlib import Path
import json

HERE = Path(__file__).resolve().parent

def read(name):
    return (HERE / name).read_text(encoding="utf-8")

def build():
    html = (read("layout.html").replace("/*STYLE*/", read("style.css"))
            .replace("/*CORE*/", read("core.js") + "\n" + read("match.js"))
            .replace("/*APP*/", "const directory="+json.dumps(json.loads(read("../desktop/companies.json"))).replace("<",r"\u003c")+";\n"+read("desktop.js") + "\n" + read("expand.js") + "\n" + read("discover.js") + "\n" + read("app.js") + "\n" + read("controls.js")))
    html += "\n<!--\n" + read("../LICENSE") + "\n-->\n"
    (HERE / "Shortlist.html").write_text(html, encoding="utf-8", newline="\n")

if __name__ == "__main__":
    build()
