// ==========================================
// 1. Переключение между формами входа и регистрации
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    const loginBlock = document.getElementById('loginBlock');
    const registerBlock = document.getElementById('registerBlock');
    const showRegisterBtn = document.getElementById('showRegister');
    const showLoginBtn = document.getElementById('showLogin');

    if (showRegisterBtn && showLoginBtn && loginBlock && registerBlock) {
        showRegisterBtn.addEventListener('click', () => {
            loginBlock.classList.add('hidden');
            registerBlock.classList.remove('hidden');
        });

        showLoginBtn.addEventListener('click', () => {
            registerBlock.classList.add('hidden');
            loginBlock.classList.remove('hidden');
        });
    }
});

// ==========================================
// 2. Обработка регистрации
// ==========================================
const registerForm = document.getElementById('registerForm');
if (registerForm) {
    registerForm.addEventListener('submit', async function(e) {
        e.preventDefault(); 

        const submitBtn = registerForm.querySelector('button[type="submit"]');
        const originalText = submitBtn.textContent;
        
        submitBtn.disabled = true;
        submitBtn.textContent = 'Отправка...';

        const username = document.getElementById('regUsername').value.trim();
        const password = document.getElementById('regPassword').value.trim();

        try {
            const response = await fetch('http://localhost:8000/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: username, password: password })
            });

            const data = await response.json();

            if (response.ok) {
                localStorage.setItem('username', username);
                alert('Регистрация успешна. Выполнен вход.');
                window.location.href = 'index.html'; 
            } else {
                alert('Ошибка: ' + (data.detail || 'Неизвестная ошибка'));
            }
        } catch (error) {
            alert('Ошибка соединения с сервером');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = originalText;
        }
    });
}

// ==========================================
// 3. Обработка входа
// ==========================================
const loginForm = document.getElementById('loginForm');
if (loginForm) {
    loginForm.addEventListener('submit', async function(e) {
        e.preventDefault();

        const submitBtn = loginForm.querySelector('button[type="submit"]');
        const originalText = submitBtn.textContent;
        
        submitBtn.disabled = true;
        submitBtn.textContent = 'Отправка...';

        const username = document.getElementById('loginUsername').value.trim();
        const password = document.getElementById('loginPassword').value.trim();
        
        try {
            const response = await fetch('http://localhost:8000/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: username, password: password })
            });

            const data = await response.json();

            if (response.ok) {
                localStorage.setItem('username', username);
                alert('Вход выполнен');
                window.location.href = 'index.html'; 
            } else {
                alert('Ошибка: ' + (data.detail || 'Неверный логин или пароль'));
            }
        } catch (error) {
            alert('Ошибка соединения с сервером');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = originalText;
        }
    });
}

// ==========================================
// 4. Проверка статуса авторизации в шапке
// ==========================================

document.addEventListener('DOMContentLoaded', () => {
    const headerActions = document.querySelector('.header-actions');
    const savedUsername = localStorage.getItem('username');
    const createBtn = document.getElementById('createBtn'); // Находим новую кнопку

    if (headerActions && savedUsername) {
        headerActions.innerHTML = `
            <a href="create.html" class="auth-btn" style="margin-right: 15px; text-decoration: none;">Написать статью</a>
            <span class="user-greeting">Привет, <b>${savedUsername}</b>!</span>
            <button id="logoutBtn" class="logout-btn">Выйти</button>
        `;

        document.getElementById('logoutBtn').addEventListener('click', () => {
            localStorage.removeItem('username');
            window.location.reload(); 
        });
    }
});

// ==========================================
// 5. Система комментариев / чатов
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    const commentsSection = document.querySelector('.comments-section');
    if (!commentsSection) return;

    // Сначала ищем ID в атрибуте (для старых статичных страниц). 
    // Если его нет, берем ID из URL (для универсального article.html).
    let articleId = commentsSection.getAttribute('data-article-id');
    if (!articleId) {
        const urlParams = new URLSearchParams(window.location.search);
        articleId = urlParams.get('id');
    }
    
    // Если идентификатора нет вообще, прерываем скрипт
    if (!articleId) return;
    const commentFormContainer = document.getElementById('commentFormContainer');
    const commentAuthPrompt = document.getElementById('commentAuthPrompt');
    const commentForm = document.getElementById('commentForm');
    const commentsList = document.getElementById('commentsList');
    const savedUsername = localStorage.getItem('username');

    // Показываем форму только авторизованным
    if (savedUsername) {
        commentFormContainer.classList.remove('hidden');
        if (commentAuthPrompt) commentAuthPrompt.classList.add('hidden');
    }

    // Загрузка существующих комментариев
    async function loadComments() {
        try {
            const response = await fetch(`http://localhost:8000/comments/${articleId}`);
            const comments = await response.json();
            
            commentsList.innerHTML = '';
            if (comments.length === 0) {
                commentsList.innerHTML = '<p>Комментариев пока нет. Будьте первым!</p>';
                return;
            }

            comments.forEach(c => {
                const date = new Date(c.timestamp + 'Z').toLocaleString('ru-RU');
                
                const deleteBtnHtml = (savedUsername === c.author) 
                    ? `<button class="delete-btn" data-id="${c.id}">Удалить</button>` 
                    : '';

                commentsList.innerHTML += `
                    <div class="comment-item">
                        <div class="comment-header">
                            <span><b>${c.author}</b> <span class="comment-date">${date}</span></span>
                            ${deleteBtnHtml}
                        </div>
                        <div class="comment-body">${c.content}</div>
                    </div>
                `;
            });

            // Обработчики для кнопок удаления
            document.querySelectorAll('.delete-btn').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    const commentId = e.target.getAttribute('data-id');
                    
                    if (confirm('Вы уверены, что хотите удалить этот комментарий?')) {
                        try {
                            const delResponse = await fetch(`http://localhost:8000/comments/${commentId}?author=${encodeURIComponent(savedUsername)}`, {
                                method: 'DELETE'
                            });

                            if (delResponse.ok) {
                                loadComments(); 
                            } else {
                                const data = await delResponse.json();
                                alert('Ошибка: ' + (data.detail || 'Не удалось удалить'));
                            }
                        } catch (error) {
                            alert('Ошибка соединения с сервером');
                        }
                    }
                });
            });
        } catch (error) {
            commentsList.innerHTML = '<p>Ошибка загрузки комментариев</p>';
        }
    }

    // Отправка нового комментария
    if (commentForm) {
        commentForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const submitBtn = commentForm.querySelector('button');
            const textInput = document.getElementById('commentText');
            const content = textInput.value.trim();
            
            submitBtn.disabled = true;
            submitBtn.textContent = 'Отправка...';
            
            try {
                const response = await fetch('http://localhost:8000/comments', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        article_id: articleId,
                        author: savedUsername,
                        content: content
                    })
                });

                if (response.ok) {
                    textInput.value = '';
                    loadComments(); 
                } else {
                    const data = await response.json();
                    alert('Ошибка сервера:\n' + JSON.stringify(data.detail, null, 2));
                }
            } catch (error) {
                alert('Ошибка соединения с сервером');
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Отправить';
            }
        });
    }

    loadComments();
});
// ==========================================
// 6. Создание новой статьи (с картинкой)
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    const createArticleForm = document.getElementById('createArticleForm');
    const authWarning = document.getElementById('authWarning');
    const savedUsername = localStorage.getItem('username');

    if (createArticleForm && authWarning) {
        if (savedUsername) {
            createArticleForm.classList.remove('hidden');
        } else {
            authWarning.classList.remove('hidden');
        }

        createArticleForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const submitBtn = createArticleForm.querySelector('button[type="submit"]');
            const originalText = submitBtn.textContent;
            submitBtn.disabled = true;
            submitBtn.textContent = 'Публикация...';

            // Формируем FormData для отправки файлов и текста вместе
            const formData = new FormData();
            formData.append('title', document.getElementById('articleTitle').value.trim());
            formData.append('slug', document.getElementById('articleSlug').value.trim().toLowerCase());
            formData.append('content', document.getElementById('articleContent').value.trim());
            formData.append('author', savedUsername);

            const imageFile = document.getElementById('articleImage').files[0];
            if (imageFile) {
                formData.append('image', imageFile);
            }

            try {
                // При отправке FormData браузер сам устанавливает правильные заголовки Content-Type
                const response = await fetch('http://localhost:8000/articles', {
                    method: 'POST',
                    body: formData 
                });

                if (response.ok) {
                    alert('Статья успешно опубликована!');
                    window.location.href = 'index.html';
                } else {
                    const data = await response.json();
                    alert('Ошибка: ' + (data.detail || 'Не удалось опубликовать'));
                }
            } catch (error) {
                alert('Ошибка соединения с сервером');
            } finally {
                submitBtn.disabled = false;
                submitBtn.textContent = originalText;
            }
        });
    }
});

// ==========================================
// 7. Загрузка списка статей и поиск (index.html)
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
    const articlesList = document.getElementById('articlesList');
    const searchInput = document.getElementById('searchInput');
    const wikiSearchContainer = document.getElementById('wikiSearchContainer');
    const searchWikiBtn = document.getElementById('searchWikiBtn');
    const wikiSearchResult = document.getElementById('wikiSearchResult');
    
    if (articlesList) {
        let allArticles = [];
        let currentSearchQuery = '';

        function renderArticles(articlesToRender) {
            articlesList.innerHTML = '';
            if (articlesToRender.length === 0) {
                articlesList.innerHTML = '<p>Локальных статей не найдено.</p>';
                return;
            }
            articlesToRender.forEach(article => {
                const date = new Date(article.timestamp + 'Z').toLocaleDateString('ru-RU');
                const imageHtml = article.image_url 
                    ? `<img src="http://localhost:8000${article.image_url}" class="article-thumb" alt="Обложка">` 
                    : '';

                articlesList.innerHTML += `
                    <div class="article-card">
                        ${imageHtml}
                        <div class="article-info">
                            <h3><a href="article.html?id=${article.slug}">${article.title}</a></h3>
                            <p class="article-meta">Автор: <b>${article.author}</b> | Опубликовано: ${date}</p>
                        </div>
                    </div>
                `;
            });
        }

        try {
            const response = await fetch('http://localhost:8000/articles');
            allArticles = await response.json();
            renderArticles(allArticles);
        } catch (error) {
            articlesList.innerHTML = '<p>Ошибка связи с сервером.</p>';
        }

        // Обработка ввода в строку поиска
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                const rawQuery = e.target.value.trim();
                const lowerQuery = rawQuery.toLowerCase();
                currentSearchQuery = rawQuery;

                // Локальный поиск
                const filtered = allArticles.filter(article => 
                    article.title.toLowerCase().includes(lowerQuery) || 
                    article.author.toLowerCase().includes(lowerQuery)
                );
                renderArticles(filtered);

                // Управление блоком Википедии
                if (rawQuery.length > 0) {
                    wikiSearchContainer.style.display = 'block';
                    searchWikiBtn.style.display = 'block';
                    searchWikiBtn.textContent = `Искать «${rawQuery}» в Википедии`;
                    wikiSearchResult.style.display = 'none'; // Скрываем старые результаты
                } else {
                    wikiSearchContainer.style.display = 'none';
                }
            });
        }

        // Нажатие на кнопку поиска в Википедии
        if (searchWikiBtn) {
            searchWikiBtn.addEventListener('click', async () => {
                if (!currentSearchQuery) return;
                
                searchWikiBtn.disabled = true;
                searchWikiBtn.textContent = 'Загрузка...';

                try {
                    // Параметр &redirects=1 исправляет ошибки регистра и окончаний
                    const url = `https://ru.wikipedia.org/w/api.php?action=query&prop=extracts&exsentences=7&explaintext=1&redirects=1&titles=${encodeURIComponent(currentSearchQuery)}&format=json&origin=*`;
                    
                    const response = await fetch(url);
                    const data = await response.json();
                    
                    const pages = data.query.pages;
                    const pageId = Object.keys(pages)[0];
		

		    if (pageId === "-1") {
                        wikiSearchResult.innerHTML = `<strong>Внимание:</strong> По запросу «${currentSearchQuery}» в Википедии статья не найдена.`;
                        wikiSearchResult.style.borderLeftColor = '#dc3545'; // Красная полоса
                    } else {
                        const pageTitle = pages[pageId].title;
                        const articleUrl = `https://ru.wikipedia.org/wiki/${encodeURIComponent(pageTitle)}`;
                        
                        wikiSearchResult.innerHTML = `
                            <strong>Источник: Википедия (${pageTitle})</strong><br><br>
                            ${pages[pageId].extract}<br><br>
                            <a href="${articleUrl}" target="_blank" class="wiki-link-btn" style="display: inline-block; margin-top: 10px;">Читать полностью на Википедии ↗</a>
                        `;
                        wikiSearchResult.style.borderLeftColor = '#0056b3'; // Синяя полоса
                    }
                    
                    wikiSearchResult.style.display = 'block';
                } catch (error) {
                    wikiSearchResult.innerHTML = '<strong>Ошибка:</strong> Не удалось связаться с Википедией.';
                    wikiSearchResult.style.borderLeftColor = '#dc3545';
                    wikiSearchResult.style.display = 'block';
                } finally {
                    searchWikiBtn.disabled = false;
                    searchWikiBtn.textContent = `Искать «${currentSearchQuery}» в Википедии`;
                }
            });
        }
    }
});
// ==========================================
// 8. Загрузка конкретной статьи (article.html)
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
    const articleContainer = document.getElementById('articleContainer');
    const commentsBlock = document.getElementById('commentsBlock');
    const savedUsername = localStorage.getItem('username'); 
    
    if (articleContainer) {
        const urlParams = new URLSearchParams(window.location.search);
        const slug = urlParams.get('id');

        if (!slug) return;

        try {
            const response = await fetch(`http://localhost:8000/articles/${slug}`);
            if (response.ok) {
                const article = await response.json();
                const date = new Date(article.timestamp + 'Z').toLocaleString('ru-RU');
                
                const imageHtml = article.image_url 
                    ? `<img src="http://localhost:8000${article.image_url}" class="article-main-img" alt="Обложка">` 
                    : '';

                const deleteArticleBtnHtml = (savedUsername === article.author) 
                    ? `<button id="deleteArticleBtn" class="delete-article-btn">Удалить статью</button>` 
                    : '';

                // Отрисовка статьи и кнопки Википедии
                articleContainer.innerHTML = `
                    <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                        <h1>${article.title}</h1>
                        ${deleteArticleBtnHtml}
                    </div>
                    <p class="article-meta" style="margin-bottom: 20px;">Автор: <b>${article.author}</b> | Опубликовано: ${date}</p>
                    ${imageHtml}
                    <div style="font-size: 16px; line-height: 1.6; white-space: pre-wrap;">${article.content}</div>
                    
                    <!-- Блок Википедии -->
                    <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #e0e0e0;">
                        <button id="loadWikiBtn" class="wiki-link-btn">Показать справку из Википедии</button>
                        <div id="wikiContent" style="display: none; margin-top: 15px; padding: 15px; background-color: #f8f9fa; border-left: 4px solid #0056b3; border-radius: 4px;"></div>
                    </div>
                `;

                // Обработчик удаления статьи
                const deleteArticleBtn = document.getElementById('deleteArticleBtn');
                if (deleteArticleBtn) {
                    deleteArticleBtn.addEventListener('click', async () => {
                        if (confirm('Удалить эту статью навсегда? Все комментарии также будут удалены.')) {
                            try {
                                const delResponse = await fetch(`http://localhost:8000/articles/${slug}?author=${encodeURIComponent(savedUsername)}`, {
                                    method: 'DELETE'
                                });

                                if (delResponse.ok) {
                                    alert('Статья удалена.');
                                    window.location.href = 'index.html'; 
                                } else {
                                    const data = await delResponse.json();
                                    alert('Ошибка: ' + (data.detail || 'Не удалось удалить'));
                                }
                            } catch (error) {
                                alert('Ошибка соединения с сервером');
                            }
                        }
                    });
                }

                // Обработчик загрузки текста из Википедии
                const loadWikiBtn = document.getElementById('loadWikiBtn');
                const wikiContent = document.getElementById('wikiContent');

                if (loadWikiBtn && wikiContent) {
                    loadWikiBtn.addEventListener('click', async () => {
                        loadWikiBtn.disabled = true;
                        loadWikiBtn.textContent = 'Загрузка...';

                        try {
                            const url = `https://ru.wikipedia.org/w/api.php?action=query&prop=extracts&exsentences=7&explaintext=1&titles=${encodeURIComponent(article.title)}&format=json&origin=*`;
                            
                            const wikiResponse = await fetch(url);
                            const data = await wikiResponse.json();
                            
                            const pages = data.query.pages;
                            const pageId = Object.keys(pages)[0];

                            if (pageId === "-1") {
                                wikiContent.innerHTML = 'Статья с таким названием не найдена в Википедии.';
                            } else {
                                wikiContent.innerHTML = `<strong>Источник: Википедия</strong><br><br>${pages[pageId].extract}`;
                            }
                            
                            wikiContent.style.display = 'block';
                            loadWikiBtn.style.display = 'none'; 
                            
                        } catch (error) {
                            alert('Ошибка при обращении к Wikipedia API');
                            loadWikiBtn.disabled = false;
                            loadWikiBtn.textContent = 'Показать справку из Википедии';
                        }
                    });
                }

                if (commentsBlock) commentsBlock.style.display = 'block';
            } else {
                articleContainer.innerHTML = '<h2>Статья не найдена.</h2>';
            }
        } catch (error) {
            articleContainer.innerHTML = '<h2>Ошибка соединения с сервером.</h2>';
        }
    }
});