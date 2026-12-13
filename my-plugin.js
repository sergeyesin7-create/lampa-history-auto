(function () {
  'use strict';

  if (window.__lampa_unfavorite_movie_plugin) return;
  window.__lampa_unfavorite_movie_plugin = true;

  var processedSessionKeys = {};
  var lastMovieCard = null;
  var lastTriggerTime = 0;

  function isMovieCard(card) {
    if (!card || typeof card !== 'object') return false;

    if (card.number_of_seasons || card.seasons || card.first_air_date) {
      return false;
    }

    var type = card.type || card.media_type || card.method || '';
    if (type === 'tv' || type === 'serial') return false;
    if (type === 'movie') return true;

    return Boolean(card.title || card.release_date);
  }

  function getCardKey(card) {
    if (!card || !card.id) return null;
    return 'movie_' + String(card.id);
  }

  function removeFromFavorites(card) {
    if (!isMovieCard(card)) return;

    var key = getCardKey(card);
    if (!key || processedSessionKeys[key]) return;

    if (!window.Lampa || !Lampa.Favorite) return;

    try {
      var fav = Lampa.Favorite;
      var inBook = typeof fav.check === 'function' ? fav.check('book', card) : false;
      var inFav = typeof fav.check === 'function' ? fav.check('favorite', card) : false;

      if (!inBook && !inFav) {
        processedSessionKeys[key] = true;
        return;
      }

      if (typeof fav.remove === 'function') {
        if (inBook) fav.remove('book', card);
        if (inFav) fav.remove('favorite', card);
      } else if (typeof fav.toggle === 'function') {
        if (inBook) fav.toggle('book', card);
        if (inFav) fav.toggle('favorite', card);
      }

      processedSessionKeys[key] = true;

      if (Lampa.Noty && typeof Lampa.Noty.show === 'function') {
        var title = card.title || card.name || 'Фильм';
        Lampa.Noty.show('Удалено из Избранного: ' + title);
      }
    } catch (e) {
      console.error('[UnfavoriteMoviePlugin]', e);
    }
  }

  function resolveMovieCard() {
    if (isMovieCard(lastMovieCard)) return lastMovieCard;

    if (window.Lampa && Lampa.Activity && typeof Lampa.Activity.active === 'function') {
      var act = Lampa.Activity.active();
      var candidates = [
        act && act.card,
        act && act.activity && act.activity.card,
        act && act.params && act.params.card,
        act && act.params && act.params.movie
      ];
      for (var i = 0; i < candidates.length; i++) {
        if (isMovieCard(candidates[i])) {
          lastMovieCard = candidates[i];
          return candidates[i];
        }
      }
    }

    return null;
  }

  function isTorrentsTrigger(target) {
    if (!target) return false;

    var el = target.closest
      ? target.closest('button, .button, .selector, .simple-button, .selectbox__item, .menu__item, [class*="button"], [class*="item"]')
      : target;

    if (!el) el = target;

    var text = (el.innerText || el.textContent || '').trim();
    if (/^торренты$/i.test(text) || /торрент/i.test(text) || /torrent/i.test(text)) {
      return true;
    }

    var attrHint = [
      el.getAttribute && el.getAttribute('data-action'),
      el.getAttribute && el.getAttribute('data-type'),
      el.className
    ].join(' ');

    return /torrent/i.test(attrHint);
  }

  function handlePotentialTrigger(target) {
    if (!isTorrentsTrigger(target)) return;

    var now = Date.now();
    if (now - lastTriggerTime < 500) return;
    lastTriggerTime = now;

    var card = resolveMovieCard();
    if (!card) return;

    setTimeout(function () {
      removeFromFavorites(card);
    }, 100);
  }

  function initPlugin() {
    if (window.Lampa && Lampa.Activity && Lampa.Activity.listener) {
      Lampa.Activity.listener.follow('full', function (event) {
        var card = event && (event.card || (event.data && event.data.movie));
        if (isMovieCard(card)) {
          lastMovieCard = card;
        }
      });
    }

    document.addEventListener('click', function (e) {
      handlePotentialTrigger(e.target);
    }, true);
  }

  if (window.appready) {
    initPlugin();
  } else if (window.Lampa && Lampa.Listener) {
    Lampa.Listener.follow('app', function (event) {
      if (event.type === 'ready') initPlugin();
    });
  } else {
    setTimeout(initPlugin, 1000);
  }
})();
