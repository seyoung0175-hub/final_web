const express = require('express');
const dbConn = require('../db/dbConnect');
const router = express.Router();

router.route('/reg')
.get((req, res) => res.render('register'))
.post(async (req, res) => {
    const { userid, passwd, name, email } = req.body ?? {};
    if (![userid, passwd, name, email].every(value => typeof value === 'string' && value.trim())) {
        return res.status(400).send('필수값이 입력되지 않았습니다.');
    }

    const duplicate = { error: true, msg: '이미 사용 중인 아이디입니다.' };
    try {
        const [rows] = await dbConn.execute('SELECT userid FROM user WHERE userid = ?', [userid]);
        if (rows.length > 0) {
            return res.render('register_res', duplicate);
        }
        await dbConn.execute(
            'INSERT INTO user (userid, password, name, email, reg_date) VALUES (?, PASSWORD(?), ?, ?, NOW())',
            [userid, passwd, name, email]
        );
        return res.render('register_res', { error: false, name });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.render('register_res', duplicate);
        }
        console.error('회원가입 DB 오류:', err.code);
        return res.status(500).send('쿼리 실행 오류');
    }
});

router.route('/login')
.get((req, res) => res.render('login'))
.post(async (req, res) => {
    const { userid, passwd } = req.body ?? {};
    if (![userid, passwd].every(value => typeof value === 'string' && value.trim())) {
        return res.status(400).send('필수값이 입력되지 않았습니다.');
    }

    try {
        const [rows] = await dbConn.execute(
            'SELECT userid, name FROM user WHERE userid = ? AND password = PASSWORD(?)',
            [userid, passwd]
        );
        if (rows.length === 0) {
            return res.status(401).render('login_res', { error: true });
        }

        await new Promise((resolve, reject) => {
            req.session.regenerate(err => err ? reject(err) : resolve());
        });
        const user = rows[0];
        req.session.userid = user.userid;
        req.session.name = user.name;
        return res.redirect(303, '/board/list');
    } catch (err) {
        console.error('로그인 오류:', err.code);
        return res.status(500).send('로그인 처리 중 오류가 발생했습니다.');
    }
});

router.post('/logout', (req, res, next) => {
    req.session.destroy(err => {
        if (err) return next(err);
        res.clearCookie('connect.sid');
        return res.redirect(303, '/users/login');
    });
});

router.get('/info', (req, res) => {
    const { userid, name } = req.session;
    if (req.accepts(['text', 'html']) === 'html') {
        return res.status(userid ? 200 : 401).render('info', { userid, name });
    }
    if (!userid) {
        return res.status(401).type('text').send('로그인이 필요합니다.');
    }
    return res.type('text').send('사용자 정보: ' + userid + ' / ' + name);
});

module.exports = router;
