const express = require('express');
const dbConn = require('../db/dbConnect');
const router = express.Router();

const POSTS_PER_PAGE = 5;
const postColumns = 'SELECT b.idx, b.userid, COALESCE(u.name, b.userid) AS author, b.title, b.content, b.hit, b.reg_date FROM board b LEFT JOIN user u ON u.userid = b.userid';

function pageNumber(value) {
    const page = Number(value);
    return Number.isSafeInteger(page) && page >= 0 ? page : 0;
}

function getPost(idx) {
    return dbConn.execute(postColumns + ' WHERE b.idx = ?', [idx]).then(([rows]) => rows[0]);
}

async function requireOwner(req, res, next) {
    const post = await getPost(req.params.idx);
    if (!post) return res.status(404).send('게시글을 찾을 수 없습니다.');
    if (post.userid !== req.session.userid) return res.status(403).send('글 작성자만 수정하거나 삭제할 수 있습니다.');
    res.locals.post = post;
    res.locals.page = pageNumber(req.query.page);
    next();
}

router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!req.session.userid) return res.redirect('/users/login');
    next();
});

router.param('idx', (req, res, next, value) => {
    if (!/^[1-9]\d*$/.test(value) || Number(value) > 2147483647) {
        return res.status(404).send('게시글을 찾을 수 없습니다.');
    }
    next();
});

router.route('/write')
.get((req, res) => res.render('write', { userid: req.session.userid }))
.post(async (req, res) => {
    const { title, content } = req.body ?? {};
    if (![title, content].every(value => typeof value === 'string' && value.trim())) {
        return res.status(400).render('write_res', { error: true, msg: '제목과 내용을 입력해 주세요.' });
    }

    await dbConn.execute(
        'INSERT INTO board (userid, title, content, hit, reg_date, reg_ip) VALUES (?, ?, ?, 0, NOW(), ?)',
        [req.session.userid, title, content, '']
    );
    return res.redirect(303, '/board/list');
});

router.get('/list{/:page}', async (req, res) => {
    const [[{ total }]] = await dbConn.execute('SELECT COUNT(*) AS total FROM board');
    const totalPages = Math.max(1, Math.ceil(total / POSTS_PER_PAGE));
    const page = Math.min(pageNumber(req.params.page), totalPages - 1);
    const [rows] = await dbConn.execute(
        'SELECT b.idx, COALESCE(u.name, b.userid) AS author, b.title, b.hit, b.reg_date FROM board b LEFT JOIN user u ON u.userid = b.userid ORDER BY b.idx DESC LIMIT ? OFFSET ?',
        [POSTS_PER_PAGE, page * POSTS_PER_PAGE]
    );
    return res.render('list', { rows, page, totalPages });
});

router.get('/view/:idx', async (req, res) => {
    const { idx } = req.params;
    await dbConn.execute('UPDATE board SET hit = hit + 1 WHERE idx = ? AND userid <> ?', [idx, req.session.userid]);
    const post = await getPost(idx);
    if (!post) return res.status(404).send('게시글을 찾을 수 없습니다.');
    return res.render('view', { post, page: pageNumber(req.query.page), isOwner: post.userid === req.session.userid });
});

router.route('/edit/:idx')
.all(requireOwner)
.get((req, res) => res.render('edit'))
.post(async (req, res) => {
    const { title, content } = req.body ?? {};
    if (![title, content].every(value => typeof value === 'string' && value.trim())) {
        return res.status(400).render('edit', { msg: '제목과 내용을 입력해 주세요.' });
    }

    const [result] = await dbConn.execute(
        'UPDATE board SET title = ?, content = ? WHERE idx = ? AND userid = ?',
        [title, content, req.params.idx, req.session.userid]
    );
    if (result.affectedRows === 0) return res.status(404).send('게시글을 찾을 수 없습니다.');
    return res.redirect(303, `/board/list/${res.locals.page}`);
});

router.route('/del/:idx')
.all(requireOwner)
.get((req, res) => res.render('del'))
.post(async (req, res) => {
    const [result] = await dbConn.execute('DELETE FROM board WHERE idx = ? AND userid = ?', [req.params.idx, req.session.userid]);
    if (result.affectedRows === 0) return res.status(404).send('게시글을 찾을 수 없습니다.');
    return res.redirect(303, `/board/list/${res.locals.page}`);
});

router.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    console.error('게시판 DB 오류:', err.code || err.message);
    return res.status(500).send('게시판 요청을 처리하지 못했습니다.');
});

module.exports = router;
