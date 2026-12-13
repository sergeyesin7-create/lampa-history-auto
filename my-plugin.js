(function () {
    'use strict';

    function startPlugin() {
        if (window.fav_to_history_plugin) return;
        window.fav_to_history_plugin = true;

        // Проверяем, что это именно фильм, а не сериал
        function isMovie(card) {
            if (!card) return false;

            // Явный тип
            if (card.media_type === 'movie') return true;
            if (card.media_type === 'tv' || card.media_type === 'tv_show') return false;

            // Классическая проверка по полям Lampa/TMDB
            var hasName = !!(card.original_name || card.name);
            var hasTitle = !!(card.original_title || card.title);
            var hasAirDate = !!card.first_air_date;
            var hasRelease = !!card.release_date;

            // Сериал — если есть original_name / name или first_air_date
            if (hasName || hasAirDate) return false;

            // Фильм — если есть title/original_title или release_date
            return hasTitle || hasRelease;
        }

        function removeFromFavorites(movie) {
            if (!movie || !movie.id) return;
            if (!isMovie(movie)) return; // только фильмы

            try {
                if (Lampa.Favorite && typeof Lampa.Favorite.remove === 'function') {
                    // Убираем из Избранного
                    Lampa.Favorite.remove('book', movie);

                    // На всякий случай и из «Нравится»
                    Lampa.Favorite.remove('like', movie);
                }
            } catch (e) {
                console.log('fav_to_history error:', e);
            }
        }

        function onPlayerStart(data) {
            // Только торренты / TorrServer
            if (!data || !data.torrent_hash) return;
            if (!data.movie) return;

            removeFromFavorites(data.movie);
        }

        function init() {
            if (Lampa.Player && Lampa.Player.listener) {
                Lampa.Player.listener.follow('start', onPlayerStart);
            }
        }

        if (window.appready) {
            init();
        } else {
            Lampa.Listener.follow('app', function (e) {
                if (e.type === 'ready') init();
            });
        }
    }

    startPlugin();
})();
