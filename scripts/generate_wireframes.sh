#!/bin/bash
FILES=("application_success.html" "trainee_dashboard.html" "magic_link.html" "admin_events.html" "admin_form_builder.html" "admin_screening.html" "admin_bulk_message.html" "admin_red_flag.html" "admin_dashboard.html")
for FILE in "${FILES[@]}"; do
    cat <<EOF > /home/mahmud-hasan/Foundation Project/Event management/design/$FILE
<!DOCTYPE html>
<html lang="bn">
<head>
    <meta charset="UTF-8">
    <title>Wireframe - $FILE</title>
    <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-[#F9F7F2] p-8">
    <h1 class="text-3xl font-bold">Placeholder: $FILE</h1>
</body>
</html>
EOF
done
