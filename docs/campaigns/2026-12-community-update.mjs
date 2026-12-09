import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import {
  communityUpdateDocument,
  renderCommunityPreview,
} from '../../lib/email/community-update.mjs'

const shared = {
  giftUrl: 'https://luma.com/yhqk9e81',
  partyUrl: 'https://stripe-lolabuilds.happyoperators.com/',
  talentUrl: 'https://talentarena.tech/',
  code: 'TA27_HACKBARNA',
}

export const copies = {
  en: {
    subject: 'Our last HackNight of the year: 14 December',
    previewText:
      'Build a gift, join the Christmas party and get a free Talent Arena XPRO pass, with MWC access too.',
    headline: ['This year, a gift.', 'Made by you.'],
    hello: 'Hi ',
    fallback: 'there',
    intro:
      'Nico here. We have one last HackNight before the year ends, a Christmas party the next day and a head start on March.',
    hero: {
      title: 'Hack Your Gift',
      illustrationAlt: 'Official Hack Your Gift HackNight poster',
      when: 'Monday 14 December · 17:30–22:00',
      where: 'Itnig · Carrer de Pujades, 100 · Barcelona',
      body: 'Make a game for a friend, a family-memory website or a useful little app. Bring your laptop and charger. Come solo or team up, then show what you made. All experience levels welcome.',
      partners:
        'Co-organised with Happy Operators. Powered by Lovable and Hanse.',
      cta: 'Join Hack Your Gift',
    },
    party: {
      illustrationAlt:
        'Official Stripe Community Barcelona Christmas meetup artwork',
      title: 'Christmas, 23 floors up',
      when: 'Tuesday 15 December · 18:30–21:00',
      where: 'Cloudworks Rambla · Torre Colón, floor 23 · Barcelona',
      body: 'The Barcelona Stripe Community Xmas Meetup brings music, food and Caga Tió with gifts to the rooftop. Christmas jumpers welcome. Places are by approval, with priority for HackBarna hackers.',
      cta: 'Request a party invitation',
    },
    offer: {
      illustrationAlt: 'Official Talent Arena 2027 registration artwork',
      title: 'Your Talent Arena XPRO pass',
      when: '1–3 March 2027 · Fira Montjuïc · Barcelona',
      details: [
        'Three days for developers and tech professionals to learn, build and meet the community. Expect technical deep dives in AI, cloud, cybersecurity and software development, hands-on workshops and 10 hackathons. XPRO opens up the specialist talks and dedicated workshops.',
        'Your XPRO ticket also gives you access to MWC Barcelona on Thursday 4 March.',
      ],
      accessNote:
        'To receive your MWC pass, attend Talent Arena in person and complete the MWC registration steps.',
      body: 'Talent Arena has offered 200 free XPRO passes for the HackBarna community. Enter this code when you register:',
      codeLabel: 'Community code',
      note: 'The organisers recommend registering before 31 December while the community allocation is available.',
      cta: 'Get your XPRO pass',
      meetup:
        'We may also have a dedicated HackBarna meetup there. Stay tuned.',
    },
    reply: 'Questions? Reply to',
    community: {
      digestIntro: 'More tech events in Barcelona: ',
      socialIntro: 'Event recaps: ',
    },
    reason:
      'You’re receiving this email because you signed up for HackBarna updates.',
    unsubscribe: 'Unsubscribe from updates',
    webUnsubscribe: 'To unsubscribe, use the link at the bottom of your email.',
  },
  es: {
    subject: 'Último HackNight del año: 14 de diciembre',
    previewText:
      'Crea un regalo, ven a la fiesta de Navidad y consigue tu pase XPRO gratuito para Talent Arena, con acceso al MWC.',
    headline: ['Este año, un regalo.', 'Hecho por ti.'],
    hello: 'Hola ',
    fallback: 'de nuevo',
    intro:
      'Soy Nico. Nos queda el último HackNight del año, una fiesta de Navidad al día siguiente y una propuesta para marzo.',
    hero: {
      title: 'Hack Your Gift',
      illustrationAlt: 'Cartel oficial de Hack Your Gift HackNight',
      when: 'Lunes 14 de diciembre · 17:30–22:00',
      where: 'Itnig · Carrer de Pujades, 100 · Barcelona',
      body: 'Crea un juego para un amigo, una web de recuerdos familiares o una pequeña app útil. Trae tu portátil y cargador. Puedes venir por tu cuenta o formar equipo y enseñar lo que hayas hecho. Todos los niveles son bienvenidos.',
      partners:
        'Coorganizado con Happy Operators. Con el apoyo de Lovable y Hanse.',
      cta: 'Apuntarme a Hack Your Gift',
    },
    party: {
      illustrationAlt:
        'Imagen oficial del encuentro navideño de Stripe Community Barcelona',
      title: 'Navidad, 23 plantas más arriba',
      when: 'Martes 15 de diciembre · 18:30–21:00',
      where: 'Cloudworks Rambla · Torre Colón, planta 23 · Barcelona',
      body: 'El Barcelona Stripe Community Xmas Meetup reúne música, comida y Caga Tió con regalos en la azotea. Puedes traer tu jersey navideño. El acceso requiere aprobación, pero los hackers de HackBarna tienen prioridad.',
      cta: 'Pedir una invitación a la fiesta',
    },
    offer: {
      illustrationAlt: 'Imagen oficial del registro de Talent Arena 2027',
      title: 'Tu pase XPRO para Talent Arena',
      when: 'Del 1 al 3 de marzo de 2027 · Fira Montjuïc · Barcelona',
      details: [
        'Tres días para aprender, crear y conocer a otros desarrolladores y profesionales tech. Habrá sesiones técnicas sobre IA, cloud, ciberseguridad y desarrollo de software, talleres prácticos y 10 hackathons. El pase XPRO da acceso al programa especializado y a talleres exclusivos.',
        'Tu entrada XPRO también te da acceso al MWC Barcelona el jueves 4 de marzo.',
      ],
      accessNote:
        'Para recibir tu pase del MWC, asiste presencialmente a Talent Arena y completa el registro del MWC.',
      body: 'Talent Arena ofrece 200 pases XPRO gratuitos para la comunidad de HackBarna. Introduce este código al registrarte:',
      codeLabel: 'Código de la comunidad',
      note: 'La organización recomienda registrarse antes del 31 de diciembre, mientras haya pases disponibles para la comunidad.',
      cta: 'Conseguir mi pase XPRO',
      meetup:
        'Puede que también organicemos un meetup de HackBarna allí. Os contamos pronto.',
    },
    reply: '¿Tienes alguna pregunta? Escríbeme a',
    community: {
      digestIntro: 'Más eventos tech en Barcelona: ',
      socialIntro: 'Así fueron nuestros eventos: ',
    },
    reason:
      'Recibes este correo porque te suscribiste a las novedades de HackBarna.',
    unsubscribe: 'Darme de baja de las novedades',
    webUnsubscribe:
      'Para darte de baja, utiliza el enlace al final del correo que recibiste.',
  },
  ca: {
    subject: 'Últim HackNight de l’any: 14 de desembre',
    previewText:
      'Crea un regal, vine a la festa de Nadal i aconsegueix un passi XPRO gratuït per a Talent Arena, amb accés al MWC.',
    headline: ['Aquest any, un regal.', 'Fet per tu.'],
    hello: 'Hola ',
    fallback: 'de nou',
    intro:
      'Sóc en Nico. Ens queda l’últim HackNight de l’any, una festa de Nadal l’endemà i una proposta per al març.',
    hero: {
      title: 'Hack Your Gift',
      illustrationAlt: 'Cartell oficial de Hack Your Gift HackNight',
      when: 'Dilluns 14 de desembre · 17:30–22:00',
      where: 'Itnig · Carrer de Pujades, 100 · Barcelona',
      body: 'Crea un joc per a un amic, un web de records familiars o una petita app útil. Porta el portàtil i el carregador. Pots venir pel teu compte o fer equip i ensenyar el que hagis fet. Tots els nivells hi són benvinguts.',
      partners:
        'Coorganitzat amb Happy Operators. Amb el suport de Lovable i Hanse.',
      cta: 'Apuntar-me a Hack Your Gift',
    },
    party: {
      illustrationAlt:
        'Imatge oficial de la trobada de Nadal de Stripe Community Barcelona',
      title: 'Nadal, 23 plantes més amunt',
      when: 'Dimarts 15 de desembre · 18:30–21:00',
      where: 'Cloudworks Rambla · Torre Colón, planta 23 · Barcelona',
      body: 'El Barcelona Stripe Community Xmas Meetup porta música, menjar i Caga Tió amb regals al terrat. Pots dur el teu jersei nadalenc. Cal aprovació per entrar-hi, però els hackers de HackBarna tenen prioritat.',
      cta: 'Demanar una invitació a la festa',
    },
    offer: {
      illustrationAlt: 'Imatge oficial del registre de Talent Arena 2027',
      title: 'El teu passi XPRO per a Talent Arena',
      when: 'De l’1 al 3 de març de 2027 · Fira Montjuïc · Barcelona',
      details: [
        'Tres dies per aprendre, crear i conèixer altres desenvolupadors i professionals tech. Hi haurà sessions tècniques d’IA, núvol, ciberseguretat i desenvolupament de programari, tallers pràctics i 10 hackathons. El passi XPRO dona accés al programa especialitzat i a tallers exclusius.',
        'La teva entrada XPRO també et dona accés al MWC Barcelona el dijous 4 de març.',
      ],
      accessNote:
        'Per rebre el passi del MWC, assisteix presencialment a Talent Arena i completa el registre del MWC.',
      body: 'Talent Arena ofereix 200 passis XPRO gratuïts per a la comunitat de HackBarna. Introdueix aquest codi en registrar-te:',
      codeLabel: 'Codi de la comunitat',
      note: 'L’organització recomana registrar-se abans del 31 de desembre, mentre hi hagi passis disponibles per a la comunitat.',
      cta: 'Aconseguir el meu passi XPRO',
      meetup:
        'Potser també hi farem una trobada de HackBarna. Us en direm més aviat.',
    },
    reply: 'Tens cap pregunta? Escriu-me a',
    community: {
      digestIntro: 'Més esdeveniments tech a Barcelona: ',
      socialIntro: 'Així van ser els nostres esdeveniments: ',
    },
    reason:
      'Reps aquest correu perquè et vas subscriure a les novetats de HackBarna.',
    unsubscribe: 'Donar-me de baixa de les novetats',
    webUnsubscribe:
      'Per donar-te de baixa, fes servir l’enllaç al final del correu que has rebut.',
  },
}

export function campaign(
  locale,
  { siteBase = 'https://www.hackbarna.com' } = {},
) {
  const c = copies[locale]
  if (!c) throw new Error('Unsupported campaign language')
  const base = new URL(siteBase)
  if (
    base.protocol !== 'https:' ||
    base.username ||
    base.password ||
    base.pathname !== '/'
  )
    throw new Error('Campaign base must be an HTTPS origin')
  const image = (name, alt, height) => ({
    src: `${base.origin}/email/community-december-2026/${name}.jpg`,
    alt,
    width: 240,
    height,
  })
  const copy = {
    ...c,
    community: {
      ...c.community,
      digestUrl: `https://digest.hackbarna.com/${locale}`,
      linkedinUrl: 'https://linkedin.com/company/hackbarna',
      instagramUrl: 'https://instagram.com/hackbarna',
    },
    languages: [
      ['en', 'English'],
      ['es', 'Castellano'],
      ['ca', 'Català'],
    ].map(([language, label]) => ({
      locale: language,
      label,
      url: `${base.origin}/newsletter/community-december-2026/${language}.html`,
    })),
    hero: {
      ...c.hero,
      illustration: image('gift', c.hero.illustrationAlt, 240),
      url: shared.giftUrl,
    },
    party: {
      ...c.party,
      illustration: image('party', c.party.illustrationAlt, 126),
      url: shared.partyUrl,
    },
    offer: {
      ...c.offer,
      illustration: image('talent', c.offer.illustrationAlt, 150),
      code: shared.code,
      url: shared.talentUrl,
    },
  }
  return { copy, document: communityUpdateDocument(copy, { locale }) }
}

// Re-render review files without accessing Resend or sending email.
if (
  process.argv[1] &&
  resolve(process.argv[1]) === new URL(import.meta.url).pathname
) {
  const out = resolve(process.argv[2] ?? '/tmp/hackbarna-community-december')
  const siteBase = process.argv[3] ?? 'https://www.hackbarna.com'
  await mkdir(out, { recursive: true })
  for (const locale of Object.keys(copies)) {
    const { copy, document } = campaign(locale, { siteBase })
    await writeFile(
      resolve(out, `${locale}.json`),
      JSON.stringify(document, null, 2),
    )
    await writeFile(
      resolve(out, `${locale}.html`),
      renderCommunityPreview(document, { locale, subject: copy.subject }),
    )
    await writeFile(
      resolve(out, `${locale}.web.html`),
      renderCommunityPreview(document, {
        locale,
        subject: copy.subject,
        webVersion: true,
        unsubscribeMessage: copy.webUnsubscribe,
      }),
    )
  }
  console.log(`Rendered EN, ES and CA review files at ${out}. No email sent.`)
}
