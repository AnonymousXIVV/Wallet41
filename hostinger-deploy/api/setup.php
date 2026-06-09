<?php
/**
 * ONE-TIME SETUP SCRIPT — Run this once after uploading to Hostinger.
 * Visit: https://yourdomain.com/api/setup.php?token=chainiq-setup-2024
 *
 * Step 1: Run migrations  → ?token=chainiq-setup-2024
 * Step 2: Create admin    → ?token=chainiq-setup-2024&action=create_admin&email=...&password=...&name=...
 *
 * DELETE this file after setup is complete.
 */

define('SETUP_TOKEN', 'chainiq-setup-2024');

if (($_GET['token'] ?? '') !== SETUP_TOKEN) {
    http_response_code(403);
    die('<h2>Access denied.</h2><p>Pass ?token=chainiq-setup-2024 to run setup.</p>');
}

require __DIR__ . '/src/Bootstrap.php';

$action = $_GET['action'] ?? 'status';

header('Content-Type: text/html; charset=utf-8');
echo '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Chain-IQ Setup</title>';
echo '<style>body{font-family:monospace;background:#111;color:#0f0;padding:20px;} ';
echo '.ok{color:#0f0} .err{color:#f44} .warn{color:#fa0} h1{color:#fff} ';
echo 'form{margin:20px 0;} label{display:block;margin:8px 0;color:#ccc;} ';
echo 'input{background:#222;color:#fff;border:1px solid #444;padding:6px 10px;width:300px;} ';
echo 'button{background:#1a6;color:#fff;border:none;padding:10px 20px;cursor:pointer;margin-top:10px;font-size:14px;}</style></head><body>';
echo '<h1>Chain-IQ Setup</h1>';

// ── Migrations ──────────────────────────────────────────────────────────────
echo '<h2>Migrations</h2><pre>';
try {
    $result = CIQ\Migrate::run();
    echo '<span class="ok">✓</span> Migrations applied: ';
    echo empty($result['applied']) ? "(none — already up to date)\n" : implode(', ', $result['applied']) . "\n";
    echo 'Schema version: ' . $result['current'] . "\n";
} catch (Throwable $e) {
    echo '<span class="err">✗ ERROR running migrations: ' . htmlspecialchars($e->getMessage()) . "</span>\n";
}
echo '</pre>';

// ── Environment checks ───────────────────────────────────────────────────────
echo '<h2>Environment</h2><pre>';

echo 'Storage directory: ' . CIQ_STORAGE . "\n";
echo 'Writable: ' . (is_writable(CIQ_STORAGE)
    ? '<span class="ok">YES ✓</span>'
    : '<span class="err">NO — run: chmod 755 api/storage/</span>') . "\n";

echo 'Database: ' . CIQ_DB_PATH . "\n";
echo 'DB exists: ' . (file_exists(CIQ_DB_PATH)
    ? '<span class="ok">YES ✓</span>'
    : '<span class="warn">NO (will be created automatically)</span>') . "\n";

$required = ['pdo', 'pdo_sqlite', 'sqlite3', 'mbstring', 'json', 'openssl'];
echo "\nPHP extensions:\n";
foreach ($required as $ext) {
    $ok = extension_loaded($ext);
    echo '  ' . $ext . ': ' . ($ok
        ? '<span class="ok">OK ✓</span>'
        : '<span class="err">MISSING ✗</span>') . "\n";
}

$jwtFile = CIQ_STORAGE . '/.jwt_secret';
echo "\nJWT secret file: " . ($jwtFile) . "\n";
echo 'JWT secret exists: ' . (file_exists($jwtFile)
    ? '<span class="ok">YES ✓</span>'
    : '<span class="warn">NO (will be auto-generated on first login)</span>') . "\n";
echo '</pre>';

// ── Create Admin Account ─────────────────────────────────────────────────────
echo '<h2>Create Admin Account</h2>';

if ($action === 'create_admin') {
    $email    = strtolower(trim($_GET['email']    ?? ''));
    $password = trim($_GET['password'] ?? '');
    $name     = trim($_GET['name']     ?? '');
    $role     = trim($_GET['role']     ?? 'Super Admin');

    $validRoles = ['Super Admin', 'Office Manager', 'Team Leader', 'Agent'];

    if ($email === '' || $password === '' || $name === '') {
        echo '<pre><span class="err">✗ email, password and name are all required.</span></pre>';
    } elseif (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        echo '<pre><span class="err">✗ Invalid email address.</span></pre>';
    } elseif (strlen($password) < 8) {
        echo '<pre><span class="err">✗ Password must be at least 8 characters.</span></pre>';
    } elseif (!in_array($role, $validRoles, true)) {
        echo '<pre><span class="err">✗ Invalid role.</span></pre>';
    } else {
        try {
            $pdo  = CIQ\Db::pdo();
            $now  = gmdate('Y-m-d\TH:i:s\Z');
            $hash = CIQ\Password::hash($password);

            $existing = $pdo->prepare('SELECT id FROM admins WHERE email = :email');
            $existing->execute([':email' => $email]);
            $row = $existing->fetch();

            if ($row) {
                $pdo->prepare(
                    'UPDATE admins SET name = :name, password_hash = :hash, plain_password = :pw,
                            role = :role, status = "Active" WHERE id = :id'
                )->execute([':name' => $name, ':hash' => $hash, ':pw' => $password,
                             ':role' => $role, ':id' => $row['id']]);
                echo '<pre><span class="ok">✓ Updated existing admin: ' . htmlspecialchars($email) . ' (' . htmlspecialchars($role) . ')</span></pre>';
            } else {
                $id = CIQ\Ulid::generate();
                $pdo->prepare(
                    'INSERT INTO admins (id, name, email, password_hash, plain_password, role, status, created_at)
                     VALUES (:id, :name, :email, :hash, :pw, :role, "Active", :created_at)'
                )->execute([':id' => $id, ':name' => $name, ':email' => $email,
                             ':hash' => $hash, ':pw' => $password, ':role' => $role, ':created_at' => $now]);
                echo '<pre><span class="ok">✓ Admin created: ' . htmlspecialchars($email) . ' (ID: ' . $id . ', Role: ' . htmlspecialchars($role) . ')</span></pre>';
            }
            echo '<pre><span class="ok">You can now log in at: <a href="../admin" style="color:#0af">/admin</a></span></pre>';
        } catch (Throwable $e) {
            echo '<pre><span class="err">✗ Error: ' . htmlspecialchars($e->getMessage()) . '</span></pre>';
        }
    }
}

// ── Admin Creation Form ──────────────────────────────────────────────────────
$base = '?token=' . SETUP_TOKEN . '&action=create_admin';
echo '<form method="GET">';
echo '<input type="hidden" name="token" value="' . SETUP_TOKEN . '">';
echo '<input type="hidden" name="action" value="create_admin">';
echo '<label>Email: <input type="email" name="email" required placeholder="admin@example.com"></label>';
echo '<label>Password (min 8 chars): <input type="password" name="password" required minlength="8"></label>';
echo '<label>Full Name: <input type="text" name="name" required placeholder="Super Admin"></label>';
echo '<label>Role:
  <select name="role" style="background:#222;color:#fff;border:1px solid #444;padding:6px 10px;">
    <option value="Super Admin">Super Admin</option>
    <option value="Office Manager">Office Manager</option>
    <option value="Team Leader">Team Leader</option>
    <option value="Agent">Agent</option>
  </select></label>';
echo '<button type="submit">Create / Update Admin</button>';
echo '</form>';

// ── Check existing admins ────────────────────────────────────────────────────
echo '<h2>Existing Admins</h2><pre>';
try {
    $admins = CIQ\Db::pdo()->query('SELECT email, name, role, status FROM admins ORDER BY created_at')->fetchAll();
    if (empty($admins)) {
        echo '<span class="warn">No admins found — use the form above to create one.</span>' . "\n";
    } else {
        foreach ($admins as $a) {
            $status = $a['status'] === 'Active' ? '<span class="ok">Active</span>' : '<span class="err">' . htmlspecialchars($a['status']) . '</span>';
            echo htmlspecialchars($a['email']) . ' — ' . htmlspecialchars($a['name']) . ' (' . htmlspecialchars($a['role']) . ') ' . $status . "\n";
        }
    }
} catch (Throwable $e) {
    echo '<span class="warn">Could not query admins (run migrations first).</span>' . "\n";
}
echo '</pre>';

echo '<hr style="border-color:#333;margin-top:30px;">';
echo '<p style="color:#666;">⚠️  <strong style="color:#fa0">Delete this file after setup is complete!</strong><br>';
echo 'Access admin panel: <a href="../admin" style="color:#0af">/admin</a> &nbsp; | &nbsp; User app: <a href="../" style="color:#0af">/</a></p>';
echo '</body></html>';
