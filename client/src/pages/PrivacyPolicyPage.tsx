import { DPDP_NOTICE_VERSION, PRIVACY_CONTACT } from '@roadcode/shared';
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Globe,
  Lock,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SimpleAnalyticsFooter } from '../components/analytics/SimpleAnalyticsBadge';
import { RoadcodeLogo } from '../components/layout/RoadcodeLogo';
import { SeoHead } from '../components/seo/SeoHead';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { useAuth } from '../hooks/useAuth';
import { ANALYTICS_PREFERENCE_KEY } from '../lib/analyticsPreference';

type NoticeLang = 'en' | 'hi';

export function PrivacyPolicyPage() {
  const { user } = useAuth();
  const [lang, setLang] = useState<NoticeLang>('en');
  const [preferenceResetFailed, setPreferenceResetFailed] = useState(false);

  const resetAnalyticsPreference = () => {
    try {
      window.localStorage.removeItem(ANALYTICS_PREFERENCE_KEY);
      window.location.reload();
    } catch {
      setPreferenceResetFailed(true);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--rc-bg)] text-[var(--rc-text)]">
      <SeoHead
        title="Privacy Notice (DPDP) | RoadCode"
        description="Read the RoadCode Privacy Notice and DPDP data protection policy."
        canonicalPath="/privacy"
      />
      <header className="sticky top-0 z-40 border-b border-[var(--rc-border)] bg-[var(--rc-surface)]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--rc-primary)]">
            <RoadcodeLogo />
          </Link>

          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Notice language"
              className="inline-flex rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-1"
            >
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                  lang === 'en'
                    ? 'bg-[var(--rc-surface)] text-[var(--rc-text)] shadow-sm'
                    : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLang('hi')}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                  lang === 'hi'
                    ? 'bg-[var(--rc-surface)] text-[var(--rc-text)] shadow-sm'
                    : 'text-[var(--rc-text-secondary)] hover:text-[var(--rc-text)]'
                }`}
              >
                हिन्दी
              </button>
            </div>

            <Link to={user ? '/settings' : '/'}>
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-3.5 w-3.5" />
                {user ? 'Back to Settings' : 'Home'}
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
        <div className="rounded-xl border border-[var(--rc-border)] bg-[var(--rc-wash)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rc-success-border)] bg-[var(--rc-surface)] px-3 py-1 text-xs font-semibold text-[var(--rc-primary)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              DPDPA 2023 &amp; DPDP Rules 2025 — Section 5 Notice
            </span>
            <span className="font-mono text-xs text-[var(--rc-text-secondary)]">
              Notice Version: {DPDP_NOTICE_VERSION} • Updated: Dec 2026
            </span>
          </div>

          <h1 className="mt-3 text-2xl font-bold text-[var(--rc-text)] sm:text-3xl">
            {lang === 'en'
              ? 'RoadCode Privacy Notice & Data Protection Disclosures'
              : 'RoadCode गोपनीयता सूचना और डेटा सुरक्षा प्रकटीकरण'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--rc-text-secondary)]">
            {lang === 'en'
              ? 'This notice is issued under Section 5 of India’s Digital Personal Data Protection Act, 2023 (DPDPA) and Rule 3 of the DPDP Rules, 2025. RoadCode is designed with data minimization: we never ask for your email address, phone number, or date of birth.'
              : 'यह सूचना भारत के डिजिटल व्यक्तिगत डेटा संरक्षण अधिनियम, 2023 (DPDPA) की धारा 5 और DPDP नियम, 2025 के नियम 3 के तहत जारी की गई है। RoadCode को डेटा न्यूनतमकरण के सिद्धांत पर बनाया गया है: हम आपसे कभी भी आपका ईमेल पता, फ़ोन नंबर या जन्मतिथि नहीं मांगते।'}
          </p>
        </div>

        {/* 1. Data Fiduciary & Grievance Officer */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <UserCheck className="h-5 w-5 text-[var(--rc-primary)]" />
              {lang === 'en'
                ? '1. Data Fiduciary & Grievance Officer (Rule 9)'
                : '1. डेटा न्यासी और शिकायत अधिकारी (नियम 9)'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-[var(--rc-text-secondary)]">
            <p>
              <strong className="text-[var(--rc-text)]">{lang === 'en' ? 'Data Fiduciary:' : 'डेटा न्यासी:'}</strong> {PRIVACY_CONTACT.dataFiduciary}
            </p>
            <p>
              <strong className="text-[var(--rc-text)]">{lang === 'en' ? 'Support & Grievance Officer:' : 'सहायता और शिकायत अधिकारी:'}</strong> {PRIVACY_CONTACT.officerShortName} —{' '}
              <a
                href={`mailto:${PRIVACY_CONTACT.email}`}
                className="font-semibold text-[var(--rc-primary)] hover:underline"
              >
                {PRIVACY_CONTACT.email}
              </a>
            </p>
            <p>
              <strong className="text-[var(--rc-text)]">{lang === 'en' ? 'Address:' : 'पता:'}</strong> {PRIVACY_CONTACT.address}
            </p>
            <p className="text-xs text-[var(--rc-text-secondary)]">
              {lang === 'en'
                ? `Acknowledgement within ${PRIVACY_CONTACT.acknowledgementSlaHours} hours; resolution target within ${PRIVACY_CONTACT.resolutionSlaDays} days via the in-app Grievance Portal or email.`
                : `${PRIVACY_CONTACT.acknowledgementSlaHours} घंटे के भीतर पावती और ${PRIVACY_CONTACT.resolutionSlaDays} दिनों के भीतर समाधान का लक्ष्य।`}
            </p>
          </CardContent>
        </Card>

        {/* 2. What Data We Collect & Why */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <FileText className="h-5 w-5 text-[var(--rc-primary)]" />
              {lang === 'en'
                ? '2. Personal Data Collected & Specific Purposes (Section 5(a))'
                : '2. एकत्र किया गया व्यक्तिगत डेटा और विशिष्ट उद्देश्य (धारा 5(a))'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--rc-border)] text-[var(--rc-text)]">
                    <th className="py-2 pr-4 font-semibold">
                      {lang === 'en' ? 'Data Category' : 'डेटा श्रेणी'}
                    </th>
                    <th className="py-2 pr-4 font-semibold">
                      {lang === 'en' ? 'Specific Purpose' : 'विशिष्ट उद्देश्य'}
                    </th>
                    <th className="py-2 font-semibold">
                      {lang === 'en' ? 'Lawful Basis' : 'कानूनी आधार'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--rc-border)] text-[var(--rc-text-secondary)]">
                  <tr>
                    <td className="py-3 pr-4 font-medium">
                      {lang === 'en' ? 'Username & Argon2id Password Hash' : 'यूज़रनेम और Argon2id पासवर्ड हैश'}
                    </td>
                    <td className="py-3 pr-4">
                      {lang === 'en'
                        ? 'Account creation, authentication, and one-time recovery code verification.'
                        : 'खाता निर्माण, प्रमाणीकरण और वन-टाइम रिकवरी कोड सत्यापन।'}
                    </td>
                    <td className="py-3 text-xs">
                      {lang === 'en' ? 'Consent (Sec 6) & User-requested service (Sec 7)' : 'सहमति (धारा 6) और सेवा अनुरोध (धारा 7)'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium">
                      {lang === 'en' ? 'Clerk Authentication Identity (Email / OAuth)' : 'Clerk प्रमाणीकरण पहचान (ईमेल / OAuth)'}
                    </td>
                    <td className="py-3 pr-4">
                      {lang === 'en'
                        ? 'Email OTP verification, password authentication, password resets, and Google/GitHub sign-in handled by Clerk. Email addresses are not stored in RoadCode’s learning database.'
                        : 'Clerk द्वारा संचालित ईमेल OTP सत्यापन, पासवर्ड प्रमाणीकरण, पासवर्ड रीसेट और Google/GitHub साइन-इन। ईमेल पते RoadCode के मुख्य डेटाबेस में संग्रहीत नहीं होते।'}
                    </td>
                    <td className="py-3 text-xs">
                      {lang === 'en' ? 'Consent (Sec 6) & User-requested service (Sec 7)' : 'सहमति (धारा 6) और सेवा अनुरोध (धारा 7)'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium">
                      {lang === 'en' ? 'Roadmaps, Study Sessions, Quizzes & Notes' : 'रोडमैप, अध्ययन सत्र, क्विज़ और नोट्स'}
                    </td>
                    <td className="py-3 pr-4">
                      {lang === 'en'
                        ? 'Tracking your learning progress, streaks, and study schedule.'
                        : 'आपकी सीखने की प्रगति, स्ट्रीक और अध्ययन समय-सारणी को ट्रैक करना।'}
                    </td>
                    <td className="py-3 text-xs">
                      {lang === 'en' ? 'Consent (Sec 6)' : 'सहमति (धारा 6)'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium">
                      {lang === 'en' ? 'Session Cookie & IP / User-Agent' : 'सत्र कुकी और IP / यूज़र-एजेंट'}
                    </td>
                    <td className="py-3 pr-4">
                      {lang === 'en'
                        ? 'Maintaining secure login state, CSRF protection, and rate limiting. No ad or analytics cookies are used.'
                        : 'सुरक्षित लॉगिन, CSRF सुरक्षा और दर-सीमा बनाए रखना। कोई विज्ञापन कुकी उपयोग नहीं होती।'}
                    </td>
                    <td className="py-3 text-xs">
                      {lang === 'en' ? 'Legitimate Use — Security (Sec 7)' : 'वैध उपयोग — सुरक्षा (धारा 7)'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium">
                      {lang === 'en'
                        ? 'Cookie-Free Traffic Analytics (Simple Analytics)'
                        : 'कुकी-रहित ट्रैफ़िक एनालिटिक्स (Simple Analytics)'}
                    </td>
                    <td className="py-3 pr-4">
                      {lang === 'en'
                        ? 'If you allow analytics in the privacy banner, Simple Analytics measures page views, referrers, and device categories without analytics cookies. See the '
                        : 'यदि आप गोपनीयता बैनर में एनालिटिक्स की अनुमति देते हैं, तो Simple Analytics बिना एनालिटिक्स कुकी के पेजव्यू, रेफ़रर और डिवाइस श्रेणियों को मापता है। '}
                      <a
                        href="https://www.simpleanalytics.com/privacy-policy"
                        className="underline"
                      >
                        {lang === 'en' ? 'Simple Analytics privacy policy' : 'Simple Analytics की गोपनीयता नीति'}
                      </a>
                      {lang === 'en' ? ' for details.' : ' में विवरण देखें।'}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-2 flex"
                        onClick={resetAnalyticsPreference}
                      >
                        {lang === 'en' ? 'Reset analytics preference' : 'एनालिटिक्स की पसंद रीसेट करें'}
                      </Button>
                      {preferenceResetFailed && (
                        <p role="alert" className="mt-2 text-sm">
                          {lang === 'en'
                            ? 'Your browser did not allow the saved preference to be cleared.'
                            : 'आपके ब्राउज़र ने सहेजी गई पसंद हटाने की अनुमति नहीं दी।'}
                        </p>
                      )}
                    </td>
                    <td className="py-3 text-xs">
                      {lang === 'en'
                        ? 'Non-personal, aggregated metrics (no profiling)'
                        : 'गैर-व्यक्तिगत, समेकित आंकड़े (कोई प्रोफ़ाइलिंग नहीं)'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium">
                      {lang === 'en'
                        ? 'Zuno AI Prompts & Resource Finder Queries (Optional)'
                        : 'Zuno AI प्रॉम्प्ट और रिसोर्स फ़ाइंडर खोज (वैकल्पिक)'}
                    </td>
                    <td className="py-3 pr-4">
                      {lang === 'en'
                        ? 'Generating roadmaps, quizzes, and study advice via Google Gemini API, and discovering live learning resources via TinyFish Search API (which receives your masked search query and preferred resource types, falling back to Gemini if unavailable). Outbound prompts and search queries automatically mask Indian PII (Aadhaar, PAN, UPI, phone, email, IFSC).'
                        : 'Google Gemini API द्वारा रोडमैप, क्विज़ व अध्ययन सलाह बनाना, और TinyFish Search API द्वारा लाइव लर्निंग संसाधन खोजना (इसे आपकी मास्क की गई खोज क्वेरी और पसंदीदा संसाधन प्रकार भेजे जाते हैं; अनुपलब्ध होने पर Gemini का उपयोग होता है)। बाहर जाने वाले प्रॉम्प्ट और खोज क्वेरी से भारतीय PII (आधार, PAN, UPI, फ़ोन, ईमेल, IFSC) स्वचालित रूप से छिपाया जाता है।'}
                    </td>
                    <td className="py-3 text-xs">
                      {lang === 'en' ? 'Separate Explicit Consent (Sec 6)' : 'पृथक स्पष्ट सहमति (धारा 6)'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium">
                      {lang === 'en' ? 'GitHub / LeetCode Public Usernames (Optional)' : 'GitHub / LeetCode सार्वजनिक यूज़रनेम (वैकल्पिक)'}
                    </td>
                    <td className="py-3 pr-4">
                      {lang === 'en'
                        ? 'Syncing public coding activity heatmaps when you connect a profile.'
                        : 'जब आप प्रोफ़ाइल जोड़ते हैं तब सार्वजनिक कोडिंग गतिविधि हीटमैप सिंक करना।'}
                    </td>
                    <td className="py-3 text-xs">
                      {lang === 'en' ? 'Explicit Consent (Sec 6)' : 'स्पष्ट सहमति (धारा 6)'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* 3. Your Data Principal Rights */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <CheckCircle2 className="h-5 w-5 text-[var(--rc-success-text)]" />
              {lang === 'en'
                ? '3. Your Rights as a Data Principal (Sections 6(4), 11–14)'
                : '3. डेटा प्रिंसिपल के रूप में आपके अधिकार (धारा 6(4), 11–14)'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-[var(--rc-text-secondary)]">
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <strong>{lang === 'en' ? 'Right to Withdraw Consent (Sec 6(4)):' : 'सहमति वापस लेने का अधिकार (धारा 6(4)):'}</strong>{' '}
                {lang === 'en'
                  ? 'Toggle optional AI or External Integration consent anytime in Settings with one click.'
                  : 'सेटिंग्स में एक क्लिक से कभी भी वैकल्पिक AI या बाहरी एकीकरण सहमति वापस लें।'}
              </li>
              <li>
                <strong>{lang === 'en' ? 'Right to Access Information (Sec 11):' : 'जानकारी प्राप्त करने का अधिकार (धारा 11):'}</strong>{' '}
                {lang === 'en'
                  ? 'Download a complete JSON summary of your personal data, purposes, and consent log from Settings.'
                  : 'सेटिंग्स से अपने व्यक्तिगत डेटा और सहमति लॉग का पूर्ण JSON निर्यात डाउनलोड करें।'}
              </li>
              <li>
                <strong>{lang === 'en' ? 'Right to Correction & Erasure (Sec 12):' : 'सुधार और विलोपन का अधिकार (धारा 12):'}</strong>{' '}
                {lang === 'en'
                  ? 'Edit your username/preferences or permanently delete your account and all associated records instantly.'
                  : 'अपना यूज़रनेम संपादित करें या अपना खाता और सभी संबंधित डेटा स्थायी रूप से तुरंत हटाएं।'}
              </li>
              <li>
                <strong>{lang === 'en' ? 'Right of Grievance Redressal (Sec 13):' : 'शिकायत निवारण का अधिकार (धारा 13):'}</strong>{' '}
                {lang === 'en'
                  ? `Submit a grievance in Settings or email ${PRIVACY_CONTACT.email}. You may also manage consent through a registered Consent Manager (Sec 6(7)) once notified.`
                  : `सेटिंग्स में शिकायत दर्ज करें या ${PRIVACY_CONTACT.email} पर ईमेल करें।`}
              </li>
              <li>
                <strong>{lang === 'en' ? 'Right to Nominate (Sec 14):' : 'नामांकन का अधिकार (धारा 14):'}</strong>{' '}
                {lang === 'en'
                  ? 'Designate a representative in Settings to exercise your rights in the event of death or incapacity.'
                  : 'मृत्यु या अक्षमता की स्थिति में अपने अधिकारों का प्रयोग करने के लिए किसी प्रतिनिधि को नामांकित करें।'}
              </li>
              <li>
                <strong>{lang === 'en' ? 'Complaint to the Board (Sec 5(c)):' : 'बोर्ड से शिकायत (धारा 5(c)):'}</strong>{' '}
                {lang === 'en'
                  ? 'If your grievance is not resolved satisfactorily, you have the right to file a complaint with the Data Protection Board of India.'
                  : 'यदि आपकी शिकायत का संतोषजनक समाधान नहीं होता है, तो आप भारतीय डेटा संरक्षण बोर्ड में शिकायत दर्ज कर सकते हैं।'}
              </li>
            </ul>

            {user && (
              <div className="pt-2">
                <Link to="/settings">
                  <Button variant="gradient" size="sm">
                    {lang === 'en' ? 'Open DPDP Rights Center in Settings' : 'सेटिंग्स में DPDP अधिकार केंद्र खोलें'}
                  </Button>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        {/* 4. Children's Data, Cross-Border, Security & Retention */}
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Lock className="h-4 w-4 text-[var(--rc-primary)]" />
                {lang === 'en' ? '4. Children’s Data (Sec 9 & Rule 10)' : '4. बच्चों का डेटा (धारा 9 और नियम 10)'}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-[var(--rc-text-secondary)]">
              {lang === 'en'
                ? 'Under DPDPA, individuals under 18 require verifiable parental consent. Adult age confirmation is a self-statement and does not itself grant AI consent. RoadCode performs zero behavioural tracking, zero cross-site profiling, and zero targeted advertising for any user.'
                : 'DPDPA के तहत, 18 वर्ष से कम आयु के व्यक्तियों के लिए सत्यापन योग्य माता-पिता की सहमति आवश्यक है। वयस्क आयु की पुष्टि एक स्व-घोषणा है और इससे AI सहमति अपने आप नहीं मिलती। RoadCode किसी भी उपयोगकर्ता के लिए कोई व्यवहारिक ट्रैकिंग या लक्षित विज्ञापन नहीं करता है।'}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Globe className="h-4 w-4 text-[var(--rc-primary)]" />
                {lang === 'en' ? '5. Cross-Border & Retention (Sec 16, Rule 8)' : '5. सीमा-पार स्थानांतरण और प्रतिधारण'}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm leading-relaxed text-[var(--rc-text-secondary)]">
              {lang === 'en'
                ? 'Optional Zuno AI prompts are processed by Google Gemini API, and optional Resource Finder searches are processed by TinyFish Search API with masked queries and preferred resource types (falling back to Gemini if unavailable), subject to Central Government notifications under Sec 16. Account data is retained while active; deleting your account removes your RoadCode account and learning records, queues uploaded files for deletion, retains anonymized security/AI/admin audit entries without user links, and attempts to delete your linked Clerk identity (Google/GitHub accounts are unaffected). Security safeguards (Rule 6) include TLS, Argon2id hashing, HttpOnly cookies, and breach intimation readiness (Rule 7).'
                : 'वैकल्पिक Zuno AI प्रॉम्प्ट Google Gemini API द्वारा और वैकल्पिक रिसोर्स फ़ाइंडर खोजें मास्क की गई क्वेरी व पसंदीदा संसाधन प्रकारों के साथ TinyFish Search API द्वारा संसाधित होती हैं (अनुपलब्ध होने पर Gemini पर फ़ॉलबैक)। खाता हटाने पर आपका RoadCode खाता व लर्निंग डेटा हटा दिया जाता है, अपलोड की गई फ़ाइलें स्टोरेज से हटाने के लिए कतारबद्ध की जाती हैं, और लिंक की गई Clerk पहचान हटाने का प्रयास किया जाता है (Google/GitHub खाते प्रभावित नहीं होते)। गुमनाम सुरक्षा/ऑडिट लॉग बिना उपयोगकर्ता लिंक के सुरक्षित रह सकते हैं। सुरक्षा उपायों में TLS, Argon2id हैशिंग और डेटा उल्लंघन सूचना तत्परता शामिल है।'}
            </CardContent>
          </Card>
        </div>

        {/* 5. Duties of Data Principal */}
        <Card>
          <CardContent className="py-4 text-xs leading-relaxed text-[var(--rc-text-secondary)]">
            <strong>{lang === 'en' ? 'Duties of Data Principal (Section 15):' : 'डेटा प्रिंसिपल के कर्तव्य (धारा 15):'}</strong>{' '}
            {lang === 'en'
              ? 'Please do not impersonate another person, suppress material information, or register false/frivolous grievances. Avoid entering sensitive third-party personal data (such as Aadhaar, PAN, or bank details) into roadmap notes or AI prompts.'
              : 'कृपया किसी अन्य व्यक्ति का रूप न लें, झूठी शिकायतें दर्ज न करें, और रोडमैप नोट्स या AI प्रॉम्प्ट में संवेदनशील व्यक्तिगत डेटा दर्ज करने से बचें।'}
          </CardContent>
        </Card>
      </main>
      <SimpleAnalyticsFooter />
    </div>
  );
}
