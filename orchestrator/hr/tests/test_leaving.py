"""/hr terminate and the relieving letter: reading the leaver (lines or one line), the work account found and
turned off only after the letter went, nothing touched on test / no / a failed send; /hr certificate making
the relieving letter next to the certificate and mailing both. LibreOffice is replaced by a fake PDF here.

Run: python3 orchestrator/hr/tests/test_leaving.py   (or orchestrator/run_checks.sh)
"""

from __future__ import annotations

import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "orchestrator/brief/tests"))

import docx
from fakes import FakeHttp, http_error

from orchestrator.hr import certificate, chat, docfill, leaving

TODAY = date(2026, 11, 19)
NOW = 1_795_000_000.0  # 2026-11-18 in India
GRAPH = "https://graph.microsoft.com/v1.0"
SVG = '<svg><text>{{ref}}</text><div style="font-size:{{name_size}}px">{{name}}</div><div>{{paragraph}}</div></svg>'
RAHUL = {"id": "u1", "displayName": "Rahul Sharma", "jobTitle": "Data Analyst", "mail": "rahul@co.com",
         "userPrincipalName": "rahul@co.com", "accountEnabled": True}


def word(path: Path, *paragraphs: list[tuple[str, bool]]) -> None:
    document = docx.Document()
    for parts in paragraphs:
        p = document.add_paragraph()
        for text, bold in parts:
            p.add_run(text).bold = bold
    document.save(str(path))


class Reading(unittest.TestCase):
    def test_one_line_in_any_order_and_the_work_address_told_apart(self):
        found, problems = leaving.parse("rahul sharma 15/12/2026 rahul@gmail.com rahul@co.com", TODAY, "co.com")
        self.assertEqual(problems, [])
        self.assertEqual((found.name, found.end, found.email, found.work),
                         ("Rahul Sharma", date(2026, 12, 15), "rahul@gmail.com", "rahul@co.com"))
        found, _ = leaving.parse("Rahul Sharma, 15th December 2026, rahul@gmail.com", TODAY, "co.com")
        self.assertEqual(found.end, date(2026, 12, 15))

    def test_lines_with_position(self):
        found, problems = leaving.parse("Name: Rahul Sharma\nLast working day: 15/12/2026\nMail: r@gmail.com\n"
                                        "Position: data analyst", TODAY, "co.com")
        self.assertEqual(problems, [])
        values = leaving.termination_values(found, "HR/2026/11/0007", TODAY)
        self.assertEqual((values["ref"], values["as_position"], values["end"]),
                         ("HR/2026/11/0007", " as Data Analyst", "15 December 2026"))

    def test_the_letter_never_goes_to_the_work_mailbox_and_every_problem_is_named(self):
        _, problems = leaving.parse("Name: Rahul\nLast day: 15/12/2026\nMail: rahul@co.com", TODAY, "co.com")
        self.assertIn("Mail: rahul@co.com is their work mailbox", problems[0])
        _, problems = leaving.parse("Rahul Sharma, rahul@co.com", TODAY, "co.com")
        self.assertEqual(len(problems), 2)  # no last day, no personal mail
        _, problems = leaving.parse("Name: R\nLast day: 1/12/2026\nMail: r@gmail.com\nSalary: 5", TODAY)
        self.assertEqual(problems, ["Not understood: 'salary'"])


class Fill(unittest.TestCase):
    def test_a_field_inside_one_run_keeps_the_bold_part_bold(self):
        with tempfile.TemporaryDirectory() as tmp:
            src, out = Path(tmp) / "t.docx", Path(tmp) / "o.docx"
            word(src, [("worked as ", False), ("{{position}}", True), (" till {{end}}.", False)])
            docfill.fill(src, {"position": "Data Analyst", "end": "15 December 2026"}, out)
            runs = docx.Document(str(out)).paragraphs[0].runs
            self.assertEqual([(r.text, bool(r.bold)) for r in runs],
                             [("worked as ", False), ("Data Analyst", True), (" till 15 December 2026.", False)])


class Flows(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.home = Path(self.tmp.name)
        self.env = mock.patch.dict("os.environ", {"HERMES_HOME": str(self.home)})
        self.env.start()
        self.state = self.home / "brief"
        (self.state / "tokens").mkdir(parents=True)
        (self.home / ".env").write_text("MS_CLIENT_ID=ms\nMS_TENANT_ID=t\n", encoding="utf-8")
        (self.state / "tokens/microsoft.json").write_text('{"refresh_token": "r0"}', encoding="utf-8")
        (self.state / "brief.yaml").write_text("hr:\n  mailbox: hr@co.com\n  cc: [boss@co.com]\n", encoding="utf-8")
        templates = self.home / "hr/templates"
        templates.mkdir(parents=True)
        word(templates / leaving.TERMINATION, [("{{ref}} {{date}} Dear {{first}},{{as_position}} {{end}}", False)])
        word(templates / leaving.RELIEVING, [("{{date}} {{ref}} {{name}} {{position}} {{start}} {{end}} "
                                              "{{his}} {{him}}", False)])
        (templates / certificate.TEMPLATE).write_text(SVG, encoding="utf-8")
        self.mails: list[dict] = []
        self.users = [RAHUL]
        self.http = FakeHttp()
        self.http.on("POST", "https://login.microsoftonline.com/t/oauth2/v2.0/token",
                     {"access_token": "a", "refresh_token": "r1"})
        self.http.on("POST", GRAPH + "/me/sendMail", lambda c: self.mails.append(c.json_body["message"]) or {})
        self.http.on("GET", GRAPH + "/me", {"mail": "me@co.com"})
        self.http.on("GET", GRAPH + "/users?", lambda c: {"value": self.users})
        self.http.on("PATCH", GRAPH + "/users/u1", b"")
        self.http.on("POST", GRAPH + "/users/u1/revokeSignInSessions", {"value": True})
        self.docs: list[str] = []
        self.pdf = mock.patch.object(chat, "convert", side_effect=self._pdf)
        self.pdf.start()
        self.render = mock.patch.object(certificate, "render", side_effect=self._render)
        self.render.start()

    def tearDown(self):
        self.render.stop()
        self.pdf.stop()
        self.env.stop()
        self.tmp.cleanup()

    def _pdf(self, docs, out_dir):
        out = []
        for d in docs:
            self.docs.append("\n".join(p.text for p in docx.Document(str(d)).paragraphs))
            pdf = out_dir / (d.stem + ".pdf")
            pdf.write_bytes(b"%PDF-1.4")
            out.append(pdf)
        return out

    def _render(self, _svg, out):
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(b"%PDF-1.4 certificate")
        return out

    def hr(self, words: str) -> str:
        return chat.handle(words, self.state, self.http, NOW)

    def turned_off(self) -> int:
        return sum(1 for c in self.http.calls if c.method == "PATCH")

    def test_preview_test_then_yes_sends_first_and_only_then_turns_the_account_off(self):
        shown = self.hr("terminate Rahul Sharma, 15/12/2026, rahul@gmail.com")
        self.assertIn("**Termination letter: Rahul Sharma**, Data Analyst", shown)  # job title from Microsoft 365
        self.assertIn("rahul@co.com (Rahul Sharma, Data Analyst) — sign-in blocked", shown)
        self.assertIn("their accounts go off today, before it", shown)
        self.assertIn("HR/2026/11/0001 18 November 2026 Dear Rahul, as Data Analyst 15 December 2026", self.docs[0])
        self.assertIn("Ref.No HR/2026/11/0001", shown)
        self.assertIn("to me@co.com only", self.hr("terminate test"))
        self.assertEqual((self.turned_off(), "ccRecipients" in self.mails[0]), (0, False))
        done = self.hr("terminate yes")
        self.assertIn("✅ Rahul Sharma: letter sent to rahul@gmail.com from hr@co.com", done)
        self.assertIn("✅ Microsoft 365: rahul@co.com turned off", done)
        self.assertIn("Slack: deactivate Rahul Sharma (rahul@co.com)", done)
        mail = self.mails[1]
        self.assertEqual(mail["toRecipients"][0]["emailAddress"]["address"], "rahul@gmail.com")
        self.assertEqual(mail["ccRecipients"], [{"emailAddress": {"address": "boss@co.com"}}])
        self.assertEqual(mail["attachments"][0]["name"], "Termination Letter - Rahul Sharma.pdf")
        patch = next(c for c in self.http.calls if c.method == "PATCH")
        self.assertEqual(patch.json_body, {"accountEnabled": False})
        self.assertEqual(self.http.count(GRAPH + "/users/u1/revokeSignInSessions"), 1)
        self.assertIn("No termination letter is waiting", self.hr("terminate yes"))
        self.assertEqual(self.turned_off(), 1)

    def test_a_failed_send_touches_no_account_and_no_drops_it(self):
        self.hr("terminate Rahul Sharma, 15/12/2026, rahul@gmail.com")
        self.http.on("POST", GRAPH + "/me/sendMail", http_error(500))
        self.assertIn("Their account was not touched", self.hr("terminate yes"))
        self.assertEqual(self.turned_off(), 0)
        self.assertIn("HR/2026/11/0002", self.hr("terminate Rahul Sharma, 15/12/2026, rahul@gmail.com"))
        dropped = self.hr("terminate no")
        self.assertIn("no account was touched", dropped)
        self.assertIn("Numbers given back: HR/2026/11/0002", dropped)
        self.assertEqual(self.turned_off(), 0)
        self.assertIn("number 0002", self.hr("certificate next"))

    def test_no_admin_consent_or_no_single_account_still_makes_the_letter_and_says_so(self):
        self.users = [RAHUL, {**RAHUL, "id": "u2"}]
        shown = self.hr("terminate Rahul Sharma, 15/12/2026, rahul@gmail.com")
        self.assertIn("⚠️ Microsoft 365: no single account named Rahul Sharma", shown)
        self.assertIn("Microsoft 365 not touched", self.hr("terminate yes"))
        self.http.on("GET", GRAPH + "/users?", http_error(403))
        shown = self.hr("terminate Rahul Sharma, 15/12/2026, rahul@gmail.com")
        self.assertIn("auth microsoft-admin", shown)
        self.assertEqual(self.turned_off(), 0)

    def test_yes_keep_sends_the_letter_and_leaves_the_account_on_till_the_last_day(self):
        shown = self.hr("terminate Rahul Sharma, 15/12/2026, rahul@gmail.com")
        self.assertIn("yes keep leaves them on", shown)
        done = self.hr("terminate yes keep")
        self.assertIn("✅ Rahul Sharma: letter sent", done)
        self.assertIn("rahul@co.com left on (keep), so they can work until 15 December 2026", done)
        self.assertEqual(len(self.mails), 1)
        self.assertEqual(self.turned_off(), 0)

    def test_several_people_each_letter_then_only_that_account(self):
        priya = {**RAHUL, "id": "u2", "displayName": "Priya Das", "mail": "priya@co.com",
                 "userPrincipalName": "priya@co.com", "jobTitle": ""}
        self.http.on("GET", GRAPH + "/users?", lambda c: {"value": [priya if "priya" in c.url.lower() else RAHUL]})
        self.http.on("PATCH", GRAPH + "/users/u2", b"")
        self.http.on("POST", GRAPH + "/users/u2/revokeSignInSessions", {"value": True})
        self.http.on("POST", GRAPH + "/me/sendMail", lambda c: (
            self.mails.append(c.json_body["message"]) or {}) if "priya" not in str(c.json_body) else
            http_error(500)(c))
        shown = self.hr("terminate Rahul Sharma, 15/12/2026, rahul@gmail.com\n"
                        "Priya Das, 20/12/2026, priya@gmail.com, priya@co.com")
        self.assertIn("**2 termination letters**", shown)
        self.assertIn("Ref.No HR/2026/11/0001", shown)
        self.assertIn("Ref.No HR/2026/11/0002", shown)
        done = self.hr("terminate yes")
        self.assertIn("✅ Rahul Sharma: letter sent", done)
        self.assertIn("❌ Not sent: Priya Das", done)
        self.assertEqual([c.url.rsplit("/", 1)[-1] for c in self.http.calls if c.method == "PATCH"], ["u1"])
        self.assertIn("Slack: deactivate Rahul Sharma (rahul@co.com) yourself", done)
        self.assertNotIn("Priya Das (", done.split("Slack:")[1])

    def test_one_account_for_two_people_or_a_shared_mail_makes_nothing(self):
        self.assertIn("rahul@co.com would be turned off for more than one person",
                      self.hr("terminate Rahul Sharma, 15/12/2026, a@gmail.com\nRahul Sharma2, 15/12/2026, b@gmail.com"))
        self.assertIn("share 'a@gmail.com'",
                      self.hr("terminate Rahul Sharma, 15/12/2026, a@gmail.com\nPriya Das, 15/12/2026, a@gmail.com"))
        self.assertEqual(self.turned_off(), 0)

    def test_certificate_comes_with_the_relieving_letter_in_one_mail(self):
        shown = self.hr("certificate Name: Kushagra\nPosition: SDE Intern\nStart: 01/08/2025\nEnd: 31/08/2026\n"
                        "Pronoun: he\nEmail: k@example.com")
        self.assertIn("Experience Certificate - Kushagra.pdf + Relieving Letter - Kushagra.pdf", shown)
        self.assertIn("18 November 2026 HR/2026/11/0001 Kushagra SDE Intern 1 August 2025 31 August 2026 his him",
                      self.docs[0])
        self.assertIn("Sent 1 of 1 certificate emails", self.hr("certificate yes"))
        mail = self.mails[0]
        self.assertEqual([a["name"] for a in mail["attachments"]],
                         ["Experience Certificate - Kushagra.pdf", "Relieving Letter - Kushagra.pdf"])
        self.assertIn("experience certificate and relieving letter", mail["body"]["content"])

    def test_two_roles_two_certificates_one_relieving_letter_one_mail(self):
        shown = self.hr("certificate Name: Shivam\nPosition: SWE Intern\nStart: March 2026\nEnd: May 2026\n"
                        "Email: s@example.com\nName: Shivam\nPosition: Software Engineer\nStart: June 2026\n"
                        "End: October 2026\nEmail: s@example.com")
        self.assertIn("File: Experience Certificate - Shivam (SWE Intern).pdf (in one email with Ref.No "
                      "HR/2026/11/0002)", shown)
        self.assertEqual(len(self.docs), 1)  # relieved once, from the last role
        self.assertIn("Software Engineer June 2026 31 October 2026", self.docs[0])
        self.assertIn("Sent 1 of 1 certificate emails", self.hr("certificate yes"))
        self.assertEqual(len(self.mails), 1)
        mail = self.mails[0]
        self.assertEqual([a["name"] for a in mail["attachments"]],
                         ["Experience Certificate - Shivam (SWE Intern).pdf",
                          "Experience Certificate - Shivam (Software Engineer).pdf", "Relieving Letter - Shivam.pdf"])
        self.assertIn("experience certificates and relieving letter", mail["body"]["content"])
        self.assertIn("SWE Intern and Software Engineer", mail["body"]["content"])


if __name__ == "__main__":
    unittest.main()
