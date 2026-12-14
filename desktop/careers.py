"""Company career sites. Construct all API hosts here, never from responses."""
import re
from urllib.parse import quote, urlencode

SITES = {
 "nvidia": [
  "NVIDIA",
  "nvidia.wd5",
  "NVIDIAExternalCareerSite"
 ],
 "salesforce": [
  "Salesforce",
  "salesforce.wd12",
  "External_Career_Site"
 ],
 "adobe": [
  "Adobe",
  "adobe.wd5",
  "external_experienced"
 ],
 "intel": [
  "Intel",
  "intel.wd1",
  "External"
 ],
 "autodesk": [
  "Autodesk",
  "autodesk.wd1",
  "Ext"
 ],
 "workday": [
  "Workday",
  "workday.wd5",
  "Workday"
 ],
 "capitalone": [
  "Capital One",
  "capitalone.wd12",
  "Capital_One"
 ],
 "cisco": [
  "Cisco",
  "cisco.wd5",
  "Cisco_Careers"
 ],
 "paypal": [
  "PayPal",
  "paypal.wd1",
  "jobs"
 ],
 "walmart": [
  "Walmart",
  "walmart.wd5",
  "WalmartExternal"
 ],
 "mastercard": [
  "Mastercard",
  "mastercard.wd1",
  "CorporateCareers"
 ],
 "disney": [
  "Disney",
  "disney.wd5",
  "disneycareer"
 ],
 "gilead": [
  "Gilead",
  "gilead.wd1",
  "gileadcareers"
 ],
 "pfizer": [
  "Pfizer",
  "pfizer.wd1",
  "PfizerCareers"
 ],
 "dell": [
  "Dell",
  "dell.wd1",
  "External"
 ],
 "bofa": [
  "Bank of America",
  "ghr.wd1",
  "Lateral-US"
 ]
}


def listings(provider, key, get, plain, matches, roles):
    if provider == "smart":
        root = f"https://api.smartrecruiters.com/v1/companies/{key}/postings"
        count = 0
        for offset in range(0, 300, 100):
            data = get(root + "?" + urlencode({"limit": 100, "offset": offset}))
            for item in data["content"]:
                loc = item.get("location") or {}
                place = ", ".join(str(loc[x]) for x in ("city", "region", "country") if loc.get(x))
                if loc.get("remote"):
                    place += " Remote"
                if not matches(item["name"], place):
                    continue
                ident = str(item["id"])
                if not re.fullmatch(r"[\w-]+", ident):
                    continue
                detail = get(root + "/" + ident)
                sections = detail.get("jobAd", {}).get("sections", {})
                desc = "\n".join(plain(it.get("text")) for it in sections.values() if isinstance(it, dict))
                yield item["name"], detail.get("postingUrl") or f"https://jobs.smartrecruiters.com/{key}/{ident}", place, desc, detail.get("applyUrl")
                count += 1
                if count >= 4:
                    return
            if offset + len(data["content"]) >= data["totalFound"] or not data["content"]:
                break
    elif provider == "workday" and key in SITES:
        _, host, site = SITES[key]
        origin = f"https://{host}.myworkdayjobs.com"
        root = origin + "/wday/cxs/" + host.split('.')[0] + "/" + site
        count = 0
        for offset in range(0, 100, 20):
            data = get(root + "/jobs", {"appliedFacets": {}, "limit": 20, "offset": offset, "searchText": ""})
            for item in data["jobPostings"]:
                place = item.get("locationsText", "")
                if not matches(item["title"], place) and not (matches(item["title"], None) and 'locations' in place.lower()):
                    continue
                path = item["externalPath"]
                if not path.startswith("/job/") or ".." in path:
                    continue
                detail = get(root + quote(path, safe='/-%_'))["jobPostingInfo"]
                place = ", ".join(filter(None, [detail.get("location"), *(detail.get("additionalLocations") or [])])) or place
                yield item["title"], origin + "/en-US/" + site + path, place, plain(detail.get("jobDescription")), ""
                count += 1
                if count >= 4:
                    return
            if len(data["jobPostings"]) < 20:
                break
    else:
        raise ValueError("Unknown company")
