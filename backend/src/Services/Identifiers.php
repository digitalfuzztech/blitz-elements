<?php
declare(strict_types=1);
namespace Blitz\Services;
use Blitz\Database\Database;
use Blitz\Http\ApiError;
final class Identifiers {
    public function __construct(private Database $db) {}
    public static function normalize(string $value): string {
        $value=strtolower(trim($value));
        if (strlen($value)>254 || !preg_match('/^[a-z0-9][a-z0-9._+\-]*@[a-z0-9][a-z0-9.\-]*\.[a-z]{2,}$/D',$value)) throw new ApiError(422,'invalid_identifier','Enter a valid email or Business Login ID.');
        return $value;
    }
    public static function stem(string $name): string {
        $ascii=iconv('UTF-8','ASCII//TRANSLIT//IGNORE',$name);
        $stem=substr(preg_replace('/[^a-z0-9]/','',strtolower($ascii ?: '')),0,48);
        if ($stem==='' || in_array($stem,['admin','administrator','products','blitz','blitzelement','blitzelements','support','security','www','root','system'],true)) $stem='business'.substr(hash('sha256',$name),0,12);
        return $stem;
    }
    /** Caller holds transaction; unique constraints arbitrate concurrent allocation. */
    public function namespace(string $business,string $name): string {
        $stem=self::stem($name);
        for($n=1;$n<=10000;$n++) {
            $candidate=$stem.($n===1?'':$n).'.com';
            try { $this->db->query('INSERT INTO be_business_identity(business_id,namespace) VALUES (?,?)',[$business,$candidate]); return $candidate; }
            catch (\PDOException $e) { if ($e->getCode()!=='23000' || $this->db->one('SELECT business_id FROM be_business_identity WHERE business_id=?',[$business])) throw $e; }
        }
        throw new ApiError(409,'allocation_failed','Unable to reserve identifier.');
    }
    public function reserve(string $user,string $kind,string $identifier,?string $membership=null): string {
        $identifier=self::normalize($identifier);
        if($kind==='business' && $this->db->one('SELECT user_id FROM be_contacts WHERE email=?',[$identifier]))throw new ApiError(409,'reserved_identifier','This identifier is reserved.');
        $this->db->query('INSERT INTO be_login_identifiers(identifier,user_id,kind,membership_id) VALUES (?,?,?,?)',[$identifier,$user,$kind,$membership]);
        return $this->db->id();
    }
    public function member(string $user,string $membership,string $name): string {
        $m=$this->db->one('SELECT b.namespace FROM be_memberships m JOIN be_business_identity b ON b.business_id=m.business_id WHERE m.id=? AND m.user_id=?',[$membership,$user]);
        if (!$m) throw new ApiError(403,'forbidden','Membership unavailable.');
        $stem=self::stem($name);
        for($n=1;$n<=10000;$n++) {
            $candidate=$stem.($n===1?'':$n).'@'.$m['namespace'];
            if($this->db->one('SELECT user_id FROM be_contacts WHERE email=?',[$candidate]))continue;
            try { return $this->reserve($user,'business',$candidate,$membership); }
            catch(\PDOException $e) { if($e->getCode()!=='23000') throw $e; }
        }
        throw new ApiError(409,'allocation_failed','Unable to reserve identifier.');
    }
}
