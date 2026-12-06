const express = require('express');
const dbConn = require('../db/dbConnect');
const router = express.Router();

router.route('/write')
.all((req, res, next) => {
    if (!req.session.userid) {
        return res.redirect('/users/login');
    }
    next();
})
.get((req, res) => res.render('write', { userid: req.session.userid }))
.post(async (req, res) => {
    const { title, content } = req.body ?? {};
    if (![title, content].every(value => typeof value === 'string' && value.trim())) {
        return res.status(400).render('write_res', { error: true, msg: '제목과 내용을 입력해 주세요.' });
    }

    try {
        await dbConn.execute(
            'INSERT INTO board (userid, title, content, hit, reg_date, reg_ip) VALUES (?, ?, ?, 0, NOW(), ?)',
            [req.session.userid, title, content, '']
        );
        return res.render('write_res', { error: false });
    } catch (err) {
        console.error('글 등록 DB 오류:', err.code);
        return res.status(500).render('write_res', { error: true, msg: '글을 등록하지 못했습니다.' });
    }
});

module.exports = router;
