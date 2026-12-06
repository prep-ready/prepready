/**
 * Społeczność.
 * tg.pl / tg.en — link do grupy na Telegramie dla danej wersji językowej. Puste = przycisk się nie pokazuje.
 * social — profile wspólne dla obu wersji językowych. Puste = ikona się nie pokazuje.
 * Te same adresy idą do sameAs w danych strukturalnych (src/layouts/Base.astro), więc Google i modele AI
 * wiedzą, które konta są nasze. Dopisując nowy profil, dopisz go w obu miejscach.
 * Adres e-mail do formularza „Dla producentów” NIE jest tutaj: ustawiasz go w GitHubie jako sekret CONTACT_EMAIL.
 */
export const community = {
  tg: {
    pl: 'https://t.me/prepreadyPL',
    en: 'https://t.me/prepready_global',
  } as Record<'pl' | 'en', string>,
  social: {
    youtube: 'https://www.youtube.com/@Prep_Ready',
    instagram: 'https://www.instagram.com/info.prepready/',
    pinterest: 'https://pl.pinterest.com/infoprepready/',
  } as Record<'youtube' | 'instagram' | 'pinterest', string>,
};

/** Wszystkie nasze profile dla danej wersji językowej, do sameAs i do stopki. */
export const profiles = (lang: 'pl' | 'en') =>
  [community.social.youtube, community.social.instagram, community.social.pinterest, community.tg[lang]].filter(Boolean);
